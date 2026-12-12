package services

import (
	"accupro/backend/internal/db"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/google/uuid"
	"golang.org/x/crypto/argon2"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

const snapshotFormat = "accupro-v26-financial-snapshot"
const previousSnapshotFormat = "accupro-v25-financial-snapshot"
const olderSnapshotFormat = "accupro-v24-financial-snapshot"
const intermediateSnapshotFormat = "accupro-v23-financial-snapshot"
const legacySnapshotFormat = "accupro-v20-financial-snapshot"
const portableMagic = "ACCUPORT20!"
const internalMagic = "ACCUPRO20DB!"

type Snapshot struct {
	Format   string             `json:"format"`
	Accounts [][]any            `json:"accounts"`
	Journals [][]any            `json:"journals"`
	Entries  [][]any            `json:"entries"`
	Settings [][]any            `json:"settings"`
	Modules  map[string][][]any `json:"modules,omitempty"`
}

// Ordered by foreign-key dependency. This is the complete non-secret financial schema;
// security/migration markers deliberately remain bound to the current device.
type snapshotModule struct{ name, columns string }

var snapshotModules = []snapshotModule{
	{"account_groups", "id,name"},
	{"account_group_links", "account_id,group_id"},
	{"journal_tags", "journal_id,kind,posting_key"},
	{"period_closures", "period,journal_id,posting_key"},
	{"budgets", "account_id,month,amount"},
	{"open_items", "id,kind,party,due_date,amount,settled,account_id,origin_journal_id,posting_key,created_at"},
	{"open_item_payments", "id,item_id,journal_id,amount,paid_date,posting_key"},
	{"bank_clearings", "entry_id,cleared_date"},
	{"bank_reconciliations", "as_of,statement_balance,book_balance,cleared_balance,posting_key,created_at"},
	{"petty_cash_events", "id,journal_id,kind,posting_key"},
	{"employees", "id,name,is_active"},
	{"employee_tax_profiles", "employee_id,ptkp,full_year"},
	{"employee_tax_year_profiles", "employee_id,tax_year,ptkp,start_month,end_month,tax_subject_full_year"},
	{"payroll_runs", "id,employee_id,month,paid_date,base_salary,allowance,other_deduction,pph21_manual,net_pay,journal_id,posting_key"},
	{"payroll_tax_details", "payroll_id,pension,category,rate_bps,annual_tax,source"},
	{"payroll_tax_adjustments", "payroll_id,withholding,refund_account_id"},
	{"inventory_items", "id,sku,name,method,inventory_account_id,cogs_account_id,revenue_account_id,quantity,total_cost"},
	{"inventory_layers", "id,item_id,remaining_qty,unit_cost,purchased_at"},
	{"inventory_movements", "id,item_id,kind,quantity,total_cost,sales_amount,journal_id,posting_key,transaction_date"},
	{"fixed_assets", "id,name,acquired_date,cost,salvage,life_months,method,asset_account_id,accum_account_id,expense_account_id,acquisition_journal_id,posting_key,posted_months,accumulated"},
	{"depreciation_postings", "asset_id,month,amount,journal_id,posting_key"},
	{"tax_rules", "id,rate_bps,exempt_amount,turnover_limit,facility_years,berlaku_mulai,sumber"},
	{"tax_business_profile", "id,taxpayer_type,prior_year_turnover,eligible,first_registered_year,tax_year"},
	{"umkm_turnover", "id,month,turnover,taxable,tax,journal_id,posting_key,rule_id"},
	{"trash_settings", "id,retention_days"},
	{"trash_items", "id,record_type,record_id,label,description,trashed_at,purge_at"},
	{"trash_journal_links", "item_id,journal_id"},
}

var snapshotModulesV25 = func() []snapshotModule {
	modules := make([]snapshotModule, 0, len(snapshotModules)-3)
	for _, module := range snapshotModules {
		if module.name != "trash_settings" && module.name != "trash_items" && module.name != "trash_journal_links" {
			modules = append(modules, module)
		}
	}
	return modules
}()

var snapshotModulesV24 = func() []snapshotModule {
	modules := append([]snapshotModule(nil), snapshotModulesV25...)
	for i := range modules {
		if modules[i].name == "employee_tax_year_profiles" {
			modules[i].columns = "employee_id,tax_year,ptkp,start_month,end_month"
		}
	}
	return modules
}()

var snapshotModulesV23 = func() []snapshotModule {
	modules := make([]snapshotModule, 0, len(snapshotModulesV25)-2)
	for _, module := range snapshotModulesV25 {
		if module.name != "employee_tax_year_profiles" && module.name != "payroll_tax_adjustments" {
			modules = append(modules, module)
		}
	}
	return modules
}()

func snapshotRows(c *sql.DB, query string, count int) ([][]any, error) {
	rows, e := c.Query(query)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	result := [][]any{}
	for rows.Next() {
		vals := make([]any, count)
		ptrs := make([]any, count)
		for i := range vals {
			ptrs[i] = &vals[i]
		}
		if e = rows.Scan(ptrs...); e != nil {
			return nil, e
		}
		for i, v := range vals {
			if b, ok := v.([]byte); ok {
				vals[i] = string(b)
			}
		}
		result = append(result, vals)
	}
	return result, rows.Err()
}
func SnapshotData(c *sql.DB) ([]byte, error) {
	s := Snapshot{Format: snapshotFormat, Accounts: [][]any{}, Journals: [][]any{}, Entries: [][]any{}, Settings: [][]any{}, Modules: map[string][][]any{}}
	definitions := []struct {
		query string
		cols  int
		dest  *[][]any
	}{{"SELECT id,code,name,category,normal_balance,is_active FROM accounts ORDER BY code", 6, &s.Accounts}, {"SELECT id,reference_no,transaction_date,description,created_at FROM journals ORDER BY id", 5, &s.Journals}, {"SELECT id,journal_id,account_id,debit,credit,memo FROM journal_entries ORDER BY id", 6, &s.Entries}, {"SELECT key,value FROM app_settings ORDER BY key", 2, &s.Settings}}
	for _, d := range definitions {
		rows, e := c.Query(d.query)
		if e != nil {
			return nil, e
		}
		for rows.Next() {
			vals := make([]any, d.cols)
			ptrs := make([]any, d.cols)
			for i := range vals {
				ptrs[i] = &vals[i]
			}
			if e = rows.Scan(ptrs...); e != nil {
				rows.Close()
				return nil, e
			}
			for i, v := range vals {
				if b, ok := v.([]byte); ok {
					vals[i] = string(b)
				}
			}
			*d.dest = append(*d.dest, vals)
		}
		e = rows.Err()
		rows.Close()
		if e != nil {
			return nil, e
		}
	}
	for _, m := range snapshotModules {
		rows, err := snapshotRows(c, "SELECT "+m.columns+" FROM "+m.name+" ORDER BY 1", len(strings.Split(m.columns, ",")))
		if err != nil {
			return nil, err
		}
		s.Modules[m.name] = rows
	}
	return json.Marshal(s)
}
func applySnapshot(c *sql.DB, content []byte) error {
	if len(content) > 150_000_000 {
		return errors.New("snapshot too large")
	}
	var s Snapshot
	if e := json.Unmarshal(content, &s); e != nil {
		return e
	}
	if (s.Format != snapshotFormat && s.Format != previousSnapshotFormat && s.Format != olderSnapshotFormat && s.Format != intermediateSnapshotFormat && s.Format != legacySnapshotFormat) || s.Accounts == nil || s.Journals == nil || s.Entries == nil || s.Settings == nil {
		return errors.New("invalid snapshot format")
	}
	modules := []snapshotModule(nil)
	if s.Format == snapshotFormat {
		modules = snapshotModules
	} else if s.Format == previousSnapshotFormat {
		modules = snapshotModulesV25
	} else if s.Format == olderSnapshotFormat {
		modules = snapshotModulesV24
	} else if s.Format == intermediateSnapshotFormat {
		modules = snapshotModulesV23
	}
	if modules != nil {
		if len(s.Modules) != len(modules) {
			return errors.New("snapshot modul tidak lengkap")
		}
		for _, module := range modules {
			if s.Modules[module.name] == nil {
				return errors.New("snapshot modul hilang: " + module.name)
			}
		}
	}
	tx, e := c.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	for i := len(snapshotModules) - 1; i >= 0; i-- {
		if _, e = tx.Exec("DELETE FROM " + snapshotModules[i].name); e != nil {
			return e
		}
	}
	if _, e = tx.Exec("DELETE FROM journal_entries;DELETE FROM journals;DELETE FROM accounts;DELETE FROM app_settings;"); e != nil {
		return e
	}
	for _, item := range []struct {
		rows  [][]any
		cols  int
		query string
	}{{s.Accounts, 6, "INSERT INTO accounts(id,code,name,category,normal_balance,is_active) VALUES(?,?,?,?,?,?)"}, {s.Journals, 5, "INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES(?,?,?,?,?)"}, {s.Entries, 6, "INSERT INTO journal_entries(id,journal_id,account_id,debit,credit,memo) VALUES(?,?,?,?,?,?)"}, {s.Settings, 2, "INSERT INTO app_settings(key,value) VALUES(?,?)"}} {
		for _, row := range item.rows {
			if len(row) != item.cols {
				return errors.New("snapshot row width invalid")
			}
			if _, e = tx.Exec(item.query, row...); e != nil {
				return e
			}
		}
	}
	if modules != nil {
		for _, module := range modules {
			cols := strings.Split(module.columns, ",")
			marks := make([]string, len(cols))
			for i := range marks {
				marks[i] = "?"
			}
			query := "INSERT INTO " + module.name + "(" + module.columns + ") VALUES(" + strings.Join(marks, ",") + ")"
			for _, row := range s.Modules[module.name] {
				if len(row) != len(cols) {
					return errors.New("snapshot modul row width invalid")
				}
				if _, e = tx.Exec(query, row...); e != nil {
					return fmt.Errorf("restore %s: %w", module.name, e)
				}
			}
		}
	} else {
		// Preserve reference configuration when importing a v0.20 portable backup.
		if _, e = tx.Exec("INSERT OR IGNORE INTO tax_rules VALUES('umkm-pre2026',50,500000000,4800000000,7,'2022-12-20','PP 55/2022 Pasal 56-60'),('umkm-2026',50,500000000,4800000000,0,'2026-04-22','PP 20/2026 Pasal I angka 3-6 dan Pasal II');INSERT OR IGNORE INTO tax_business_profile(id,taxpayer_type) VALUES(1,'orang pribadi')"); e != nil {
			return e
		}
	}
	if s.Format == intermediateSnapshotFormat {
		// v0.23 backups stored one PTKP profile per employee. Rebuild the year-scoped
		// profiles for years that contain automatic payroll rows.
		if _, e = tx.Exec(`INSERT OR IGNORE INTO employee_tax_year_profiles(employee_id,tax_year,ptkp,start_month,end_month)
SELECT DISTINCT profile.employee_id,CAST(substr(run.month,1,4) AS INTEGER),profile.ptkp,1,12
FROM employee_tax_profiles profile JOIN payroll_runs run ON run.employee_id=profile.employee_id JOIN payroll_tax_details detail ON detail.payroll_id=run.id`); e != nil {
			return e
		}
	}
	// Older snapshots predate Trash. Restoring one still initializes the new
	// per-device retention preference without importing any secret app state.
	if _, e = tx.Exec("INSERT OR IGNORE INTO trash_settings(id,retention_days) VALUES(1,30)"); e != nil {
		return e
	}
	return tx.Commit()
}
func BackupDir(root string) string { return filepath.Join(root, "backups") }
func deriveInternal(key []byte) []byte {
	hash := sha256.Sum256(append([]byte("accupro-internal-backup-v20:"), key...))
	return hash[:]
}

// Rust v0.20 internal backups use magic + 12-byte nonce + GCM ciphertext WITHOUT AD.
func sealLegacy(key []byte, magic string, data []byte) ([]byte, error) {
	block, e := aes.NewCipher(key)
	if e != nil {
		return nil, e
	}
	g, e := cipher.NewGCM(block)
	if e != nil {
		return nil, e
	}
	nonce := make([]byte, 12)
	if _, e = rand.Read(nonce); e != nil {
		return nil, e
	}
	return g.Seal(append([]byte(magic), nonce...), nonce, data, nil), nil
}
func openLegacy(key []byte, magic string, data []byte) ([]byte, error) {
	if !strings.HasPrefix(string(data), magic) || len(data) < len(magic)+28 {
		return nil, errors.New("invalid encrypted backup")
	}
	block, e := aes.NewCipher(key)
	if e != nil {
		return nil, e
	}
	g, e := cipher.NewGCM(block)
	if e != nil {
		return nil, e
	}
	return g.Open(nil, data[len(magic):len(magic)+12], data[len(magic)+12:], nil)
}

// AutoBackupKeep adalah jumlah cadangan otomatis terbaru yang disimpan. Cadangan manual tidak pernah dihapus.
const AutoBackupKeep = 5

const autoBackupPrefix = "accupro-secure-backup-auto-"

func SaveBackup(c *sql.DB, dir string, key []byte) (string, error) {
	return saveBackupNamed(c, dir, key, "")
}

// SaveAutoBackup membuat cadangan terjadwal lalu memangkas cadangan otomatis yang lebih lama dari AutoBackupKeep.
func SaveAutoBackup(c *sql.DB, dir string, key []byte) (string, error) {
	name, e := saveBackupNamed(c, dir, key, "auto-")
	if e != nil {
		return "", e
	}
	// Cadangan baru sudah tersimpan; kegagalan memangkas tidak membatalkannya.
	_ = PruneAutoBackups(dir, AutoBackupKeep)
	return name, nil
}

func saveBackupNamed(c *sql.DB, dir string, key []byte, kind string) (string, error) {
	content, e := SnapshotData(c)
	if e != nil {
		return "", e
	}
	sealed, e := sealLegacy(deriveInternal(key), internalMagic, content)
	if e != nil {
		return "", e
	}
	name := "accupro-secure-backup-" + kind + time.Now().UTC().Format("20060102T150405Z") + "-" + uuid.NewString() + ".apbak"
	return name, db.Atomic(filepath.Join(BackupDir(dir), name), sealed)
}

// PruneAutoBackups menghapus cadangan otomatis tertua sampai tersisa keep file. Nama diurutkan kronologis.
func PruneAutoBackups(dir string, keep int) error {
	names, e := ListBackup(dir)
	if e != nil {
		return e
	}
	auto := []string{}
	for _, name := range names {
		if strings.HasPrefix(name, autoBackupPrefix) {
			auto = append(auto, name)
		}
	}
	var firstErr error
	for len(auto) > keep {
		if e := os.Remove(filepath.Join(BackupDir(dir), auto[0])); e != nil && !os.IsNotExist(e) && firstErr == nil {
			firstErr = e
		}
		auto = auto[1:]
	}
	return firstErr
}
func ListBackup(dir string) ([]string, error) {
	files, e := os.ReadDir(BackupDir(dir))
	if os.IsNotExist(e) {
		return []string{}, nil
	}
	if e != nil {
		return nil, e
	}
	names := []string{}
	for _, f := range files {
		if f.Type().IsRegular() && strings.HasPrefix(f.Name(), "accupro-secure-backup-") && strings.HasSuffix(f.Name(), ".apbak") {
			names = append(names, f.Name())
		}
	}
	sort.Strings(names)
	return names, nil
}
func RestoreBackup(c *sql.DB, dir, name string, key []byte) error {
	if !strings.HasPrefix(name, "accupro-secure-backup-") || !strings.HasSuffix(name, ".apbak") || strings.ContainsAny(name, "/\\") || len(name) > 130 {
		return errors.New("invalid backup name")
	}
	path := filepath.Join(BackupDir(dir), name)
	info, e := os.Lstat(path)
	if e != nil {
		return e
	}
	if !info.Mode().IsRegular() || info.Size() > 150_000_100 {
		return errors.New("invalid backup file")
	}
	sealed, e := os.ReadFile(path)
	if e != nil {
		return e
	}
	content, e := openLegacy(deriveInternal(key), internalMagic, sealed)
	if e != nil {
		return e
	}
	if _, e = SaveBackup(c, dir, key); e != nil {
		return e
	}
	return applySnapshot(c, content)
}

type PortableExport struct {
	Filename      string `json:"filename"`
	RecoveryCode  string `json:"recovery_code"`
	EncryptedData string `json:"encrypted_data"`
}

func PortableExportData(c *sql.DB) (PortableExport, error) {
	content, e := SnapshotData(c)
	if e != nil {
		return PortableExport{}, e
	}
	if len(content) > 16_000_000 {
		return PortableExport{}, errors.New("backup exceeds 16 MB")
	}
	codeBytes, e := Random(18)
	if e != nil {
		return PortableExport{}, e
	}
	salt, e := Random(16)
	if e != nil {
		return PortableExport{}, e
	}
	code := base64.RawURLEncoding.EncodeToString(codeBytes)
	k := argon2.IDKey([]byte(code), salt, 2, 19456, 1, 32)
	sealed, e := sealLegacy(k, "", content)
	if e != nil {
		return PortableExport{}, e
	}
	blob := append(append([]byte(portableMagic), salt...), sealed...)
	return PortableExport{Filename: "accupro-portable-" + time.Now().UTC().Format("20060102T150405Z") + ".apbak", RecoveryCode: code, EncryptedData: base64.RawURLEncoding.EncodeToString(blob)}, nil
}
func PortableImportData(c *sql.DB, dir string, key []byte, encoded, code string) error {
	if len(encoded) > 32_000_000 || len(code) != 24 {
		return errors.New("invalid portable backup")
	}
	blob, e := base64.RawURLEncoding.DecodeString(encoded)
	if e != nil || len(blob) < len(portableMagic)+16+28 || !strings.HasPrefix(string(blob), portableMagic) {
		return errors.New("invalid portable backup")
	}
	salt := blob[len(portableMagic) : len(portableMagic)+16]
	k := argon2.IDKey([]byte(code), salt, 2, 19456, 1, 32)
	plain, e := openLegacy(k, "", blob[len(portableMagic)+16:])
	if e != nil {
		return errors.New("wrong recovery code or damaged backup")
	}
	if _, e = SaveBackup(c, dir, key); e != nil {
		return e
	}
	return applySnapshot(c, plain)
}

var _ = fmt.Sprintf

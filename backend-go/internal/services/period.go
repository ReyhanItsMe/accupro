package services

import (
	"accupro/backend/internal/models"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
)

// TrialRow includes every account, including unused accounts. Pre-adjustment
// excludes all adjustments and closings; post-adjustment includes adjustments,
// but excludes closings so that income accounts remain visible in the worksheet.
type TrialRow struct {
	AccountID string `json:"account_id"`
	Code      string `json:"code"`
	Name      string `json:"name"`
	Category  string `json:"category"`
	Debit     int64  `json:"debit"`
	Credit    int64  `json:"credit"`
}
type TrialBalance struct {
	Rows        []TrialRow `json:"rows"`
	TotalDebit  int64      `json:"total_debit"`
	TotalCredit int64      `json:"total_credit"`
}

func Trial(c *sql.DB, end, stage string) (TrialBalance, error) {
	out := TrialBalance{Rows: []TrialRow{}}
	if !validDate(end) || (stage != "PRE" && stage != "POST") {
		return out, errors.New("Tanggal/tahap neraca saldo tidak valid")
	}
	rows, err := c.Query(`SELECT a.id,a.code,a.name,a.category,COALESCE(SUM(CASE WHEN j.transaction_date<=? AND (t.kind IS NULL OR (?='POST' AND t.kind='ADJUSTMENT')) THEN e.debit-e.credit ELSE 0 END),0) FROM accounts a LEFT JOIN journal_entries e ON e.account_id=a.id LEFT JOIN journals j ON j.id=e.journal_id AND NOT EXISTS (SELECT 1 FROM trash_journal_links x WHERE x.journal_id=j.id) LEFT JOIN journal_tags t ON t.journal_id=j.id GROUP BY a.id ORDER BY a.code`, end, stage)
	if err != nil {
		return out, err
	}
	defer rows.Close()
	for rows.Next() {
		var r TrialRow
		var net int64
		if err = rows.Scan(&r.AccountID, &r.Code, &r.Name, &r.Category, &net); err != nil {
			return out, err
		}
		if net > 0 {
			r.Debit = net
			out.TotalDebit += net
		} else {
			r.Credit = -net
			out.TotalCredit -= net
		}
		out.Rows = append(out.Rows, r)
	}
	if err = rows.Err(); err != nil {
		return out, err
	}
	if out.TotalDebit != out.TotalCredit {
		return out, errors.New("Neraca saldo tidak seimbang; periksa integritas data")
	}
	return out, nil
}
func UpdateAccount(c *sql.DB, id, name string, active bool, group string) (any, error) {
	name = strings.TrimSpace(name)
	group = strings.TrimSpace(group)
	if id == "" || len([]rune(name)) == 0 || len([]rune(name)) > 120 || len([]rune(group)) > 80 {
		return nil, errors.New("Nama/grup akun tidak valid")
	}
	tx, e := c.Begin()
	if e != nil {
		return nil, e
	}
	defer tx.Rollback()
	var exists int
	if e = tx.QueryRow("SELECT count(*) FROM accounts WHERE id=?", id).Scan(&exists); e != nil {
		return nil, e
	}
	if exists == 0 {
		return nil, errors.New("Akun tidak ditemukan")
	}
	if !active {
		if e = tx.QueryRow("SELECT count(*) FROM journal_entries WHERE account_id=?", id).Scan(&exists); e != nil {
			return nil, e
		}
		if exists > 0 {
			return nil, errors.New("Akun terpakai tidak dapat dinonaktifkan")
		}
	}
	enabled := 0
	if active {
		enabled = 1
	}
	if _, e = tx.Exec("UPDATE accounts SET name=?,is_active=? WHERE id=?", name, enabled, id); e != nil {
		return nil, e
	}
	if group == "" {
		_, e = tx.Exec("DELETE FROM account_group_links WHERE account_id=?", id)
	} else {
		if _, e = tx.Exec("INSERT OR IGNORE INTO account_groups(id,name) VALUES(?,?)", uuid.NewString(), group); e != nil {
			return nil, e
		}
		_, e = tx.Exec("INSERT INTO account_group_links(account_id,group_id) VALUES(?,(SELECT id FROM account_groups WHERE name=?)) ON CONFLICT(account_id) DO UPDATE SET group_id=excluded.group_id", id, group)
	}
	if e != nil {
		return nil, e
	}
	if e = tx.Commit(); e != nil {
		return nil, e
	}
	return map[string]any{"id": id, "name": name, "is_active": active, "group": group}, nil
}
func AccountGroups(c *sql.DB) ([]map[string]string, error) {
	rows, e := c.Query(`SELECT a.id,COALESCE(g.name,'') FROM accounts a LEFT JOIN account_group_links l ON l.account_id=a.id LEFT JOIN account_groups g ON g.id=l.group_id ORDER BY a.code`)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	out := []map[string]string{}
	for rows.Next() {
		var id, group string
		if e = rows.Scan(&id, &group); e != nil {
			return nil, e
		}
		out = append(out, map[string]string{"account_id": id, "group": group})
	}
	return out, rows.Err()
}
func Closed(c *sql.DB, date string) error {
	var n int
	if e := c.QueryRow("SELECT count(*) FROM period_closures WHERE period>=?", date[:7]).Scan(&n); e != nil {
		return e
	}
	if n > 0 {
		return errors.New("Periode sudah ditutup; jurnal tanggal ini ditolak")
	}
	return nil
}

// Preview is recomputed at commit; fingerprint ties confirmation to the exact
// account balances, selection and period. The closing journal is inserted with
// a unique posting key in the same transaction as the period marker.
type ClosingPreview struct {
	Period          string               `json:"period"`
	EquityAccountID string               `json:"equity_account_id"`
	Profit          int64                `json:"profit"`
	Entries         []models.CreateEntry `json:"entries"`
	Fingerprint     string               `json:"fingerprint"`
}

func PreviewClose(c *sql.DB, period, equityID string) (ClosingPreview, error) {
	out := ClosingPreview{Period: period, EquityAccountID: equityID, Entries: []models.CreateEntry{}}
	t, e := time.Parse("2006-01", period)
	if e != nil || t.Format("2006-01") != period {
		return out, errors.New("Periode harus YYYY-MM")
	}
	var category string
	var active int
	if e = c.QueryRow("SELECT category,is_active FROM accounts WHERE id=?", equityID).Scan(&category, &active); e != nil || category != "EQUITY" || active != 1 {
		return out, errors.New("Pilih akun ekuitas aktif")
	}
	var count int
	if e = c.QueryRow("SELECT count(*) FROM period_closures WHERE period=?", period).Scan(&count); e != nil {
		return out, e
	}
	if count > 0 {
		return out, errors.New("Periode sudah ditutup")
	}
	// Close in chronological order; do not create retroactive closing journals.
	if e = c.QueryRow("SELECT count(*) FROM period_closures WHERE period>?", period).Scan(&count); e != nil {
		return out, e
	}
	if count > 0 {
		return out, errors.New("Periode berikutnya sudah ditutup")
	}
	trial, e := Trial(c, t.AddDate(0, 1, -1).Format("2006-01-02"), "POST")
	if e != nil {
		return out, e
	}
	// Period activity only, excluding prior period closing entries.
	rows, e := c.Query(`SELECT a.id,a.category,COALESCE(SUM(e.debit-e.credit),0) FROM journal_entries e JOIN journals j ON j.id=e.journal_id JOIN accounts a ON a.id=e.account_id LEFT JOIN journal_tags t ON t.journal_id=j.id WHERE j.transaction_date>=? AND j.transaction_date<? AND NOT EXISTS (SELECT 1 FROM trash_journal_links x WHERE x.journal_id=j.id) AND (t.kind IS NULL OR t.kind='ADJUSTMENT') AND a.category IN ('REVENUE','EXPENSE') GROUP BY a.id,a.category ORDER BY a.code`, period+"-01", t.AddDate(0, 1, 0).Format("2006-01-02"))
	if e != nil {
		return out, e
	}
	defer rows.Close()
	_ = trial // already checked the worksheet balances before preparing close
	var net int64
	for rows.Next() {
		var id, cat string
		var balance int64
		if e = rows.Scan(&id, &cat, &balance); e != nil {
			return out, e
		}
		if balance == 0 {
			continue
		}
		net += balance
		line := models.CreateEntry{AccountID: id}
		if balance > 0 {
			line.Credit = balance
		} else {
			line.Debit = -balance
		}
		out.Entries = append(out.Entries, line)
	}
	if e = rows.Err(); e != nil {
		return out, e
	}
	out.Profit = -net
	if net != 0 {
		line := models.CreateEntry{AccountID: equityID}
		if net > 0 {
			line.Debit = net
		} else {
			line.Credit = -net
		}
		out.Entries = append(out.Entries, line)
	}
	raw, _ := json.Marshal(struct {
		Period, EquityID string
		Entries          []models.CreateEntry
	}{period, equityID, out.Entries})
	hash := sha256.Sum256(raw)
	out.Fingerprint = hex.EncodeToString(hash[:])
	return out, nil
}
func PostClose(c *sql.DB, period, equityID, fingerprint string) (any, error) {
	p, e := PreviewClose(c, period, equityID)
	if e != nil {
		return nil, e
	}
	if fingerprint == "" || fingerprint != p.Fingerprint {
		return nil, errors.New("Pratinjau berubah; muat ulang sebelum konfirmasi")
	}
	if len(p.Entries) == 0 {
		return nil, errors.New("Tidak ada saldo pendapatan/beban untuk ditutup")
	}
	tx, e := c.Begin()
	if e != nil {
		return nil, e
	}
	defer tx.Rollback()
	id := uuid.NewString()
	date := period + "-01"
	t, _ := time.Parse("2006-01-02", date)
	date = t.AddDate(0, 1, -1).Format("2006-01-02")
	key := "close:" + period
	if _, e = tx.Exec("INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES(?,?,?,?,?)", id, "CLS-"+period, date, "Penutupan periode "+period, time.Now().UTC().Format(time.RFC3339Nano)); e != nil {
		return nil, e
	}
	for _, line := range p.Entries {
		if _, e = tx.Exec("INSERT INTO journal_entries(id,journal_id,account_id,debit,credit) VALUES(?,?,?,?,?)", uuid.NewString(), id, line.AccountID, line.Debit, line.Credit); e != nil {
			return nil, e
		}
	}
	if _, e = tx.Exec("INSERT INTO journal_tags(journal_id,kind,posting_key) VALUES(?,'CLOSING',?)", id, key); e != nil {
		return nil, e
	}
	if _, e = tx.Exec("INSERT INTO period_closures(period,journal_id,posting_key) VALUES(?,?,?)", period, id, key); e != nil {
		return nil, e
	}
	if e = tx.Commit(); e != nil {
		return nil, e
	}
	return map[string]string{"journal_id": id, "posting_key": key}, nil
}

type AdjustmentPreview struct {
	Date        string               `json:"transaction_date"`
	Description string               `json:"description"`
	Entries     []models.CreateEntry `json:"entries"`
	Fingerprint string               `json:"fingerprint"`
}

func PreviewAdjustment(c *sql.DB, date, description string, lines []models.CreateEntry) (AdjustmentPreview, error) {
	p := AdjustmentPreview{Date: date, Description: strings.TrimSpace(description), Entries: lines}
	if !validDate(date) || p.Description == "" || len([]rune(p.Description)) > 500 || len(lines) < 2 || len(lines) > 100 {
		return p, errors.New("Tanggal/keterangan/baris penyesuaian tidak valid")
	}
	if e := Closed(c, date); e != nil {
		return p, e
	}
	var deb, cred int64
	for _, line := range lines {
		if line.Debit < 0 || line.Credit < 0 || (line.Debit > 0) == (line.Credit > 0) || line.Debit > safe || line.Credit > safe || deb > safe-line.Debit || cred > safe-line.Credit {
			return p, errors.New("Nominal penyesuaian tidak valid")
		}
		var active int
		if e := c.QueryRow("SELECT is_active FROM accounts WHERE id=?", line.AccountID).Scan(&active); e != nil || active != 1 {
			return p, errors.New("Akun tidak aktif atau tidak ditemukan")
		}
		deb += line.Debit
		cred += line.Credit
	}
	if deb == 0 || deb != cred {
		return p, errors.New("Jurnal penyesuaian tidak seimbang")
	}
	b, _ := json.Marshal(p)
	h := sha256.Sum256(b)
	p.Fingerprint = hex.EncodeToString(h[:])
	return p, nil
}
func PostAdjustment(c *sql.DB, date, description, key, fingerprint string, lines []models.CreateEntry) (any, error) {
	if len(key) < 8 || len(key) > 120 {
		return nil, errors.New("Kunci idempoten tidak valid")
	}
	p, e := PreviewAdjustment(c, date, description, lines)
	if e != nil {
		return nil, e
	}
	if fingerprint == "" || fingerprint != p.Fingerprint {
		return nil, errors.New("Pratinjau penyesuaian berubah; ulangi sebelum posting")
	}
	description = p.Description
	// The outer engine mutex serializes financial operations. A duplicate key is
	// rejected, never re-posted. Use the existing balanced-journal validator.
	var exists int
	if e := c.QueryRow("SELECT count(*) FROM journal_tags WHERE posting_key=?", key).Scan(&exists); e != nil {
		return nil, e
	}
	if exists > 0 {
		return nil, errors.New("Jurnal penyesuaian sudah pernah diposting")
	}
	return createJournalTagged(c, date, description, lines, "ADJUSTMENT", "adjust:"+key, nil)
}

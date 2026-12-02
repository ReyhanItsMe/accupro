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

const snapshotFormat = "accupro-v20-financial-snapshot"
const portableMagic = "ACCUPORT20!"
const internalMagic = "ACCUPRO20DB!"

type Snapshot struct {
	Format   string  `json:"format"`
	Accounts [][]any `json:"accounts"`
	Journals [][]any `json:"journals"`
	Entries  [][]any `json:"entries"`
	Settings [][]any `json:"settings"`
}

func SnapshotData(c *sql.DB) ([]byte, error) {
	s := Snapshot{Format: snapshotFormat, Accounts: [][]any{}, Journals: [][]any{}, Entries: [][]any{}, Settings: [][]any{}}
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
	if s.Format != snapshotFormat || s.Accounts == nil || s.Journals == nil || s.Entries == nil || s.Settings == nil {
		return errors.New("invalid snapshot format")
	}
	tx, e := c.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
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
func SaveBackup(c *sql.DB, dir string, key []byte) (string, error) {
	content, e := SnapshotData(c)
	if e != nil {
		return "", e
	}
	sealed, e := sealLegacy(deriveInternal(key), internalMagic, content)
	if e != nil {
		return "", e
	}
	name := "accupro-secure-backup-" + time.Now().UTC().Format("20060102T150405Z") + "-" + uuid.NewString() + ".apbak"
	return name, db.Atomic(filepath.Join(BackupDir(dir), name), sealed)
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

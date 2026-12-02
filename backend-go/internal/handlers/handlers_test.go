package handlers

import (
	"accupro/backend/internal/db"
	"accupro/backend/internal/models"
	"accupro/backend/internal/services"
	"bytes"
	"crypto/ed25519"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestOfflineAccountingEncryptionAndPortableCrossDevice(t *testing.T) {
	dir := t.TempDir()
	pub, priv, e := ed25519.GenerateKey(nil)
	if e != nil {
		t.Fatal(e)
	}
	key := bytes.Repeat([]byte{42}, 32)
	dev := "AP-1234ABCD"
	a, e := New(dir, dev, key, hex.EncodeToString(pub))
	if e != nil {
		t.Fatal(e)
	}
	call := func(cmd string, p any) (json.RawMessage, error) { b, _ := json.Marshal(p); return a.Invoke(cmd, b) }
	if _, e = call("get_accounts", map[string]any{}); e == nil {
		t.Fatal("license gate bypassed")
	}
	token, e := services.LicenseSign(models.LicensePayload{LicenseID: "first", DeviceID: dev, Plan: "MONTHLY", IssuedAt: time.Now().Unix() - 100, ExpiresAt: time.Now().Unix() + 86400}, priv)
	if e != nil {
		t.Fatal(e)
	}
	if _, e = call("activate_license", map[string]any{"payload": map[string]any{"license_token": token}}); e != nil {
		t.Fatal(e)
	}
	raw, e := call("get_accounts", map[string]any{})
	if e != nil {
		t.Fatal(e)
	}
	var accounts []models.Account
	if e = json.Unmarshal(raw, &accounts); e != nil || len(accounts) != 8 {
		t.Fatalf("accounts: %s %v", raw, e)
	}
	var cash, revenue string
	for _, v := range accounts {
		if v.Code == "1101" {
			cash = v.ID
		}
		if v.Code == "4101" {
			revenue = v.ID
		}
	}
	bad := map[string]any{"payload": map[string]any{"transaction_date": "2026-11-30", "description": "private purchase", "entries": []map[string]any{{"account_id": cash, "debit": 1000}, {"account_id": revenue, "credit": 999}}}}
	if _, e = call("create_journal", bad); e == nil {
		t.Fatal("unbalanced accepted")
	}
	bad["payload"].(map[string]any)["entries"] = []map[string]any{{"account_id": cash, "debit": 1000}, {"account_id": revenue, "credit": 1000}}
	if _, e = call("create_journal", bad); e != nil {
		t.Fatal(e)
	}
	image, e := os.ReadFile(filepath.Join(dir, "accupro-go-v21.enc"))
	if e != nil {
		t.Fatal(e)
	}
	if bytes.Contains(image, []byte("SQLite format 3")) || bytes.Contains(image, []byte("private purchase")) {
		t.Fatal("plaintext on disk")
	}
	portable, e := call("export_portable_database", nil)
	if e != nil {
		t.Fatal(e)
	}
	var exported services.PortableExport
	if e = json.Unmarshal(portable, &exported); e != nil {
		t.Fatal(e)
	}
	second, e := New(t.TempDir(), "AP-6543ABCD", bytes.Repeat([]byte{43}, 32), hex.EncodeToString(pub))
	if e != nil {
		t.Fatal(e)
	}
	if _, e = second.Invoke("import_portable_database", []byte(`{"payload":{}}`)); e == nil {
		t.Fatal("unlicensed restore accepted")
	}
	secondToken, _ := services.LicenseSign(models.LicensePayload{LicenseID: "second", DeviceID: "AP-6543ABCD", Plan: "MONTHLY", IssuedAt: time.Now().Unix() - 100, ExpiresAt: time.Now().Unix() + 86400}, priv)
	if _, e = second.Invoke("activate_license", mustJSON(map[string]any{"payload": map[string]any{"license_token": secondToken}})); e != nil {
		t.Fatal(e)
	}
	if _, e = second.Invoke("import_portable_database", mustJSON(map[string]any{"payload": map[string]any{"encrypted_data": exported.EncryptedData, "recovery_code": exported.RecoveryCode}})); e != nil {
		t.Fatal(e)
	}
	st, e := second.Invoke("get_license_status", nil)
	if e != nil || !bytes.Contains(st, []byte(`"ACTIVE"`)) {
		t.Fatalf("target license lost: %s %v", st, e)
	}
	rows, e := second.Invoke("get_journals", nil)
	if e != nil || !bytes.Contains(rows, []byte("private purchase")) {
		t.Fatalf("journals not restored: %s %v", rows, e)
	}
	if _, e = call("import_portable_database", mustJSON(map[string]any{"payload": map[string]any{"encrypted_data": exported.EncryptedData, "recovery_code": "X" + exported.RecoveryCode[1:]}})); e == nil {
		t.Fatal("wrong recovery accepted")
	}
	if _, e = call("get_journals", nil); e != nil {
		t.Fatal(e)
	}
	if e = a.Store.Close(); e != nil {
		t.Fatal(e)
	}
	if _, e = db.New(dir, bytes.Repeat([]byte{43}, 32)); e == nil {
		t.Fatal("wrong database key accepted")
	}
	if _, e = db.New(dir, key); e != nil {
		t.Fatal(e)
	}
	_ = strings.TrimSpace
}
func mustJSON(v any) []byte { b, _ := json.Marshal(v); return b }

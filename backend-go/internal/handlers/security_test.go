package handlers

import (
	"accupro/backend/internal/models"
	"accupro/backend/internal/services"
	"bytes"
	"crypto/ed25519"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestOptionalPINRecoveryAndNoPlaintext(t *testing.T) {
	pub, priv, _ := ed25519.GenerateKey(nil)
	dir := t.TempDir()
	key := bytes.Repeat([]byte{0x45}, 32)
	a, e := New(dir, "AP-12345678", key, hex.EncodeToString(pub))
	if e != nil {
		t.Fatal(e)
	}
	token, _ := services.LicenseSign(models.LicensePayload{LicenseID: "id", DeviceID: a.Device, Plan: "MONTHLY", IssuedAt: time.Now().Unix() - 100, ExpiresAt: time.Now().Unix() + 86400}, priv)
	if _, e = a.Invoke("activate_license", mustJSON(map[string]any{"payload": map[string]any{"license_token": token}})); e != nil {
		t.Fatal(e)
	}
	st, e := a.Invoke("get_security_status", nil)
	if e != nil || !bytes.Contains(st, []byte(`"configured":false`)) {
		t.Fatalf("PIN not optional: %s %v", st, e)
	}
	r, e := a.Invoke("setup_pin", mustJSON(map[string]any{"payload": map[string]string{"pin": "123456"}}))
	if e != nil {
		t.Fatal(e)
	}
	var setup struct {
		Code string `json:"recovery_code"`
	}
	json.Unmarshal(r, &setup)
	if len(setup.Code) != 24 {
		t.Fatal("recovery code not high entropy")
	}
	if _, e = a.Invoke("lock_app", nil); e != nil {
		t.Fatal(e)
	}
	if _, e = a.Invoke("get_accounts", nil); e == nil {
		t.Fatal("locked access")
	}
	if _, e = a.Invoke("unlock_pin", mustJSON(map[string]any{"payload": map[string]string{"pin": "999999"}})); e == nil {
		t.Fatal("wrong PIN accepted")
	}
	if _, e = a.Invoke("unlock_pin", mustJSON(map[string]any{"payload": map[string]string{"pin": "123456"}})); e != nil {
		t.Fatal(e)
	}
	if _, e = a.Invoke("get_accounts", nil); e != nil {
		t.Fatal(e)
	}
	if _, e = a.Invoke("reset_pin", mustJSON(map[string]any{"payload": map[string]string{"recovery_code": setup.Code, "new_pin": "654321"}})); e != nil {
		t.Fatal(e)
	}
	b, e := os.ReadFile(filepath.Join(dir, "accupro-go-v21.enc"))
	if e != nil {
		t.Fatal(e)
	}
	if bytes.Contains(b, []byte("123456")) || bytes.Contains(b, []byte("SQLite format 3")) {
		t.Fatal("plaintext leaked")
	}
	a.Store.Close()
	a, e = New(dir, "AP-12345678", key, hex.EncodeToString(pub))
	if e != nil {
		t.Fatal(e)
	}
	if _, e = a.Invoke("unlock_pin", mustJSON(map[string]any{"payload": map[string]string{"pin": "654321"}})); e != nil {
		t.Fatal(e)
	}
}

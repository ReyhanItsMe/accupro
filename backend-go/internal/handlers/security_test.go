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
	"strings"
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
	for _, command := range []struct {
		name string
		args []byte
	}{{"set_biometric_enabled", mustJSON(map[string]any{"payload": map[string]any{"pin": "123456", "enabled": true}})}, {"unlock_biometric", nil}} {
		if _, err := a.Invoke(command.name, command.args); err == nil || !strings.Contains(err.Error(), "BIOMETRIC_UNAVAILABLE") {
			t.Fatalf("public Go invoke accepted %s without Android BiometricPrompt: %v", command.name, err)
		}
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
	resetResult, e := a.Invoke("reset_pin", mustJSON(map[string]any{"payload": map[string]string{"recovery_code": setup.Code, "new_pin": "654321"}}))
	if e != nil {
		t.Fatal(e)
	}
	var rotated struct {
		RecoveryCode string `json:"recovery_code"`
	}
	if e = json.Unmarshal(resetResult, &rotated); e != nil || len(rotated.RecoveryCode) != 24 || rotated.RecoveryCode == setup.Code {
		t.Fatalf("recovery code was not rotated: %+v %v", rotated, e)
	}
	if _, e = a.Invoke("reset_pin", mustJSON(map[string]any{"payload": map[string]string{"recovery_code": setup.Code, "new_pin": "111222"}})); e == nil {
		t.Fatal("previous recovery code remained reusable after reset")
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

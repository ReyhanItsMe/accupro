package services

import (
	"accupro/backend/internal/models"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"strings"
	"testing"
)

func TestLicenseStrictAndDevIdentity(t *testing.T) {
	id, e := DevDeviceID(t.TempDir())
	if e != nil || !devicePattern.MatchString(id) {
		t.Fatalf("new dev identity: %q %v", id, e)
	}
	pub, priv, e := ed25519.GenerateKey(nil)
	if e != nil {
		t.Fatal(e)
	}
	p := models.LicensePayload{LicenseID: "id", DeviceID: id, Plan: "MONTHLY", IssuedAt: 100, ExpiresAt: 200}
	token, e := LicenseSign(p, priv)
	if e != nil {
		t.Fatal(e)
	}
	if _, e = LicenseVerify(token, pub); e != nil {
		t.Fatal(e)
	}
	if _, e = LicenseVerify(token+"x", pub); e == nil {
		t.Fatal("tampered signature accepted")
	}
	b, e := json.Marshal(map[string]any{"license_id": "id", "device_id": id, "plan": "MONTHLY", "issued_at": 100, "expires_at": 200, "extra": "unauthorized"})
	if e != nil {
		t.Fatal(e)
	}
	tkn := base64.RawURLEncoding.EncodeToString(b) + "." + base64.RawURLEncoding.EncodeToString(ed25519.Sign(priv, b))
	if _, e = LicenseVerify(tkn, pub); e == nil {
		t.Fatal("unknown field accepted")
	}
	_ = strings.TrimSpace
}

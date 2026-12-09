package services

import (
	"accupro/backend/internal/models"
	"bytes"
	"crypto/ed25519"
	cryptorand "crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

var devicePattern = regexp.MustCompile(`^AP-[A-F0-9]{8}$`)

func DeviceID(raw string) string {
	digest := sha256.Sum256([]byte("accupro-v1" + strings.TrimSpace(raw)))
	return "AP-" + strings.ToUpper(hex.EncodeToString(digest[:4]))
}
func DevDeviceID(dir string) (string, error) {
	path := filepath.Join(dir, ".dev_device_id")
	b, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		b, err = Random(32)
		if err != nil {
			return "", err
		}
		if err = os.WriteFile(path, []byte(hex.EncodeToString(b)), 0600); err != nil {
			return "", err
		}
		b, err = os.ReadFile(path)
	}
	if err != nil {
		return "", err
	}
	if len(strings.TrimSpace(string(b))) != 64 {
		return "", errors.New("device identity corrupt")
	}
	return DeviceID(string(b)), nil
}
func Random(n int) ([]byte, error) { b := make([]byte, n); _, err := randRead(b); return b, err }

// randRead is kept in one place so token generation never relies on math/rand.
var randRead = func(b []byte) (int, error) { return cryptorand.Read(b) }

func LicenseSign(p models.LicensePayload, key ed25519.PrivateKey) (string, error) {
	data, err := json.Marshal(p)
	if err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(data) + "." + base64.RawURLEncoding.EncodeToString(ed25519.Sign(key, data)), nil
}
func LicenseVerify(token string, key ed25519.PublicKey) (models.LicensePayload, error) {
	p := models.LicensePayload{}
	if len(key) != 32 || len(token) > 4096 {
		return p, errors.New("INVALID_TOKEN")
	}
	parts := strings.Split(token, ".")
	if len(parts) != 2 {
		return p, errors.New("INVALID_TOKEN")
	}
	data, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return p, errors.New("INVALID_TOKEN")
	}
	sig, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil || !ed25519.Verify(key, data, sig) {
		return p, errors.New("INVALID_TOKEN")
	}
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	if err = decoder.Decode(&p); err != nil {
		return p, errors.New("INVALID_TOKEN")
	}
	var trailing any
	if decoder.Decode(&trailing) != io.EOF {
		return p, errors.New("INVALID_TOKEN")
	}
	if p.Plan != "MONTHLY" || p.LicenseID == "" || len(p.LicenseID) > 128 || !devicePattern.MatchString(p.DeviceID) || p.IssuedAt < 1 || p.ExpiresAt <= p.IssuedAt {
		return p, errors.New("INVALID_TOKEN")
	}
	return p, nil
}
func licenseState(c *sql.DB) (*models.LicenseState, error) {
	var s models.LicenseState
	err := c.QueryRow("SELECT license_token,license_id,device_id,issued_at,expires_at,last_seen_at,activated_at FROM license_state WHERE id=1").Scan(&s.Token, &s.LicenseID, &s.DeviceID, &s.IssuedAt, &s.ExpiresAt, &s.LastSeenAt, &s.ActivatedAt)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &s, nil
}
func LicenseStatus(c *sql.DB, device string, pub ed25519.PublicKey, now int64) (models.LicenseStatus, error) {
	r := models.LicenseStatus{Status: "UNACTIVATED", DeviceID: device}
	s, err := licenseState(c)
	if err != nil {
		return r, err
	}
	if s == nil {
		return r, nil
	}
	if now < s.LastSeenAt-300 {
		r.Status = "CLOCK_TAMPERED"
		return r, nil
	}
	if _, err = c.Exec("UPDATE license_state SET last_seen_at=MAX(last_seen_at,?) WHERE id=1", now); err != nil {
		return r, err
	}
	if s.Token == "" {
		return r, nil
	}
	r.LicenseID = &s.LicenseID
	r.ExpiresAt = &s.ExpiresAt
	days := (max(0, s.ExpiresAt-now) + 86399) / 86400
	r.DaysRemaining = &days
	r.Status = "INVALID"
	p, e := LicenseVerify(s.Token, pub)
	if e != nil || p.DeviceID != device || s.DeviceID != device || p.IssuedAt != s.IssuedAt || p.ExpiresAt != s.ExpiresAt || p.LicenseID != s.LicenseID {
		return r, nil
	}
	if now >= s.ExpiresAt {
		r.Status = "EXPIRED"
	} else {
		r.Status = "ACTIVE"
		r.IsExpiringSoon = s.ExpiresAt-now <= 5*86400
	}
	return r, nil
}
func RequireLicense(c *sql.DB, device string, pub ed25519.PublicKey) error {
	st, err := LicenseStatus(c, device, pub, time.Now().Unix())
	if err != nil {
		return err
	}
	if st.Status != "ACTIVE" {
		return errors.New("LICENSE_REQUIRED")
	}
	return nil
}
func Activate(c *sql.DB, device, token string, pub ed25519.PublicKey) (models.LicenseStatus, error) {
	now := time.Now().Unix()
	if len(pub) != 32 {
		return models.LicenseStatus{}, errors.New("PUBLIC_KEY_UNCONFIGURED")
	}
	prev, err := licenseState(c)
	if err != nil {
		return models.LicenseStatus{}, err
	}
	if prev != nil && now < prev.LastSeenAt-300 {
		return models.LicenseStatus{}, errors.New("CLOCK_TAMPERED")
	}
	p, err := LicenseVerify(strings.TrimSpace(token), pub)
	if err != nil {
		return models.LicenseStatus{}, err
	}
	if p.DeviceID != device {
		return models.LicenseStatus{}, errors.New("DEVICE_MISMATCH")
	}
	if p.IssuedAt > now+300 {
		return models.LicenseStatus{}, errors.New("INVALID_TOKEN")
	}
	if p.ExpiresAt <= now {
		return models.LicenseStatus{}, errors.New("TOKEN_EXPIRED")
	}
	if prev != nil && (p.IssuedAt <= prev.IssuedAt || (prev.Token != "" && p.ExpiresAt <= prev.ExpiresAt)) {
		return models.LicenseStatus{}, errors.New("TOKEN_ALREADY_USED")
	}
	_, err = c.Exec(`INSERT INTO license_state(id,license_token,license_id,device_id,issued_at,expires_at,last_seen_at,activated_at) VALUES(1,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET license_token=excluded.license_token,license_id=excluded.license_id,device_id=excluded.device_id,issued_at=excluded.issued_at,expires_at=excluded.expires_at,last_seen_at=excluded.last_seen_at,activated_at=excluded.activated_at`, strings.TrimSpace(token), p.LicenseID, device, p.IssuedAt, p.ExpiresAt, max(now, p.IssuedAt), now)
	if err != nil {
		return models.LicenseStatus{}, err
	}
	return LicenseStatus(c, device, pub, now)
}
func Clear(c *sql.DB, device string, pub ed25519.PublicKey) (models.LicenseStatus, error) {
	now := time.Now().Unix()
	_, err := c.Exec("UPDATE license_state SET license_token='',license_id='',device_id=?,last_seen_at=MAX(last_seen_at,?) WHERE id=1", device, now)
	if err != nil {
		return models.LicenseStatus{}, err
	}
	return LicenseStatus(c, device, pub, now)
}
func PublicKey(hexstr string) (ed25519.PublicKey, error) {
	b, err := hex.DecodeString(strings.TrimSpace(hexstr))
	if err != nil || len(b) != 32 {
		return nil, fmt.Errorf("PUBLIC_KEY_UNCONFIGURED")
	}
	return b, nil
}

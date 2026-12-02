package services

import (
	"accupro/backend/internal/models"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"errors"
	"fmt"
	"golang.org/x/crypto/argon2"
	"regexp"
	"strings"
	"time"
)

var pinPattern = regexp.MustCompile(`^[0-9]{6,12}$`)

type Session struct {
	Unlocked    bool
	PickerUntil time.Time
}
type pinRecord struct {
	hash, recovery           string
	failed, until, biometric int64
}

func pinState(c *sql.DB) (*pinRecord, error) {
	v := &pinRecord{}
	e := c.QueryRow("SELECT pin_hash,recovery_hash,failed_attempts,lock_until,biometric_enabled FROM security_state WHERE id=1").Scan(&v.hash, &v.recovery, &v.failed, &v.until, &v.biometric)
	if e == sql.ErrNoRows {
		return nil, nil
	}
	return v, e
}
func hashSecret(s string) (string, error) {
	salt, e := Random(16)
	if e != nil {
		return "", e
	}
	digest := argon2.IDKey([]byte(s), salt, 2, 19456, 1, 32)
	return fmt.Sprintf("$argon2id$v=19$m=19456,t=2,p=1$%s$%s", base64.RawStdEncoding.EncodeToString(salt), base64.RawStdEncoding.EncodeToString(digest)), nil
}
func verifySecret(s, phc string) bool {
	parts := strings.Split(phc, "$")
	if len(parts) != 6 || parts[1] != "argon2id" || parts[2] != "v=19" {
		return false
	}
	var m, t, p uint32
	if _, e := fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d", &m, &t, &p); e != nil || m < 8 || m > 65536 || t < 1 || t > 4 || p < 1 || p > 4 {
		return false
	}
	salt, e := base64.RawStdEncoding.DecodeString(parts[4])
	if e != nil {
		return false
	}
	expected, e := base64.RawStdEncoding.DecodeString(parts[5])
	if e != nil || len(expected) != 32 {
		return false
	}
	got := argon2.IDKey([]byte(s), salt, t, m, uint8(p), uint32(len(expected)))
	return subtle.ConstantTimeCompare(got, expected) == 1
}
func SecurityStatus(c *sql.DB, s *Session) (models.SecurityStatus, error) {
	v, e := pinState(c)
	if e != nil {
		return models.SecurityStatus{}, e
	}
	if v == nil {
		return models.SecurityStatus{}, nil
	}
	return models.SecurityStatus{Configured: true, Unlocked: s.Unlocked, BiometricEnabled: v.biometric != 0, RetryAfterSeconds: max(0, v.until-time.Now().Unix())}, nil
}
func RequireUnlocked(c *sql.DB, s *Session) error {
	v, e := pinState(c)
	if e != nil {
		return e
	}
	if v != nil && !s.Unlocked {
		return errors.New("APP_LOCKED")
	}
	return nil
}
func SetupPIN(c *sql.DB, s *Session, pin string) (any, error) {
	if !pinPattern.MatchString(pin) {
		return nil, errors.New("PIN harus 6–12 angka")
	}
	v, e := pinState(c)
	if e != nil {
		return nil, e
	}
	if v != nil {
		return nil, errors.New("PIN_ALREADY_SET")
	}
	codeBytes, e := Random(18)
	if e != nil {
		return nil, e
	}
	code := base64.RawURLEncoding.EncodeToString(codeBytes)
	ph, e := hashSecret(pin)
	if e != nil {
		return nil, e
	}
	rh, e := hashSecret(code)
	if e != nil {
		return nil, e
	}
	_, e = c.Exec("INSERT INTO security_state(id,pin_hash,recovery_hash) VALUES(1,?,?)", ph, rh)
	if e != nil {
		return nil, e
	}
	s.Unlocked = true
	st, e := SecurityStatus(c, s)
	return map[string]any{"status": st, "recovery_code": code}, e
}
func UnlockPIN(c *sql.DB, s *Session, pin string) (models.SecurityStatus, error) {
	s.Unlocked = false
	v, e := pinState(c)
	if e != nil {
		return models.SecurityStatus{}, e
	}
	if v == nil {
		return models.SecurityStatus{}, errors.New("PIN_NOT_SET")
	}
	now := time.Now().Unix()
	if now < v.until {
		return models.SecurityStatus{}, errors.New("PIN_RATE_LIMITED")
	}
	if !verifySecret(pin, v.hash) {
		attempts := v.failed + 1
		cooldown := int64(0)
		if attempts >= 5 {
			shift := min(6, attempts-5)
			cooldown = 60 << shift
		}
		if _, e = c.Exec("UPDATE security_state SET failed_attempts=?,lock_until=? WHERE id=1", attempts, now+cooldown); e != nil {
			return models.SecurityStatus{}, e
		}
		return models.SecurityStatus{}, errors.New("INVALID_PIN")
	}
	if _, e = c.Exec("UPDATE security_state SET failed_attempts=0,lock_until=0 WHERE id=1"); e != nil {
		return models.SecurityStatus{}, e
	}
	s.Unlocked = true
	return SecurityStatus(c, s)
}
func ChangePIN(c *sql.DB, s *Session, old, newPIN string) (models.SecurityStatus, error) {
	if !pinPattern.MatchString(newPIN) {
		return models.SecurityStatus{}, errors.New("PIN invalid")
	}
	if _, e := UnlockPIN(c, s, old); e != nil {
		return models.SecurityStatus{}, e
	}
	h, e := hashSecret(newPIN)
	if e != nil {
		return models.SecurityStatus{}, e
	}
	_, e = c.Exec("UPDATE security_state SET pin_hash=? WHERE id=1", h)
	if e != nil {
		return models.SecurityStatus{}, e
	}
	return SecurityStatus(c, s)
}
func ResetPIN(c *sql.DB, s *Session, code, newPIN string) (any, error) {
	s.Unlocked = false
	if !pinPattern.MatchString(newPIN) {
		return nil, errors.New("PIN invalid")
	}
	v, e := pinState(c)
	if e != nil {
		return nil, e
	}
	if v == nil || !verifySecret(strings.TrimSpace(code), v.recovery) {
		return nil, errors.New("INVALID_RECOVERY")
	}
	pinHash, e := hashSecret(newPIN)
	if e != nil {
		return nil, e
	}
	codeBytes, e := Random(18)
	if e != nil {
		return nil, e
	}
	nextCode := base64.RawURLEncoding.EncodeToString(codeBytes)
	recoveryHash, e := hashSecret(nextCode)
	if e != nil {
		return nil, e
	}
	if _, e = c.Exec("UPDATE security_state SET pin_hash=?,recovery_hash=?,failed_attempts=0,lock_until=0,biometric_enabled=0 WHERE id=1", pinHash, recoveryHash); e != nil {
		return nil, e
	}
	s.Unlocked = true
	status, e := SecurityStatus(c, s)
	if e != nil {
		return nil, e
	}
	return map[string]any{"status": status, "recovery_code": nextCode}, nil
}
func DisablePIN(c *sql.DB, s *Session, pin string) (models.SecurityStatus, error) {
	if e := RequireUnlocked(c, s); e != nil {
		return models.SecurityStatus{}, e
	}
	if _, e := UnlockPIN(c, s, pin); e != nil {
		return models.SecurityStatus{}, e
	}
	if _, e := c.Exec("DELETE FROM security_state WHERE id=1"); e != nil {
		return models.SecurityStatus{}, e
	}
	s.Unlocked = false
	return SecurityStatus(c, s)
}
func Biometrics(c *sql.DB, s *Session, enabled bool) (models.SecurityStatus, error) {
	v, e := pinState(c)
	if e != nil {
		return models.SecurityStatus{}, e
	}
	if v == nil {
		return models.SecurityStatus{}, errors.New("PIN_NOT_SET")
	}
	if _, e = c.Exec("UPDATE security_state SET biometric_enabled=? WHERE id=1", enabled); e != nil {
		return models.SecurityStatus{}, e
	}
	s.Unlocked = true
	return SecurityStatus(c, s)
}

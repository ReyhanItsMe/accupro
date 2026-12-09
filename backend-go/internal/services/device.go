package services

import (
	cryptorand "crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"os"
	"path/filepath"
	"regexp"
	"strings"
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

// randRead is kept in one place so random IDs and codes never rely on math/rand.
var randRead = func(b []byte) (int, error) { return cryptorand.Read(b) }

// Package mobile exposes primitive-only signatures suitable for gomobile bind.
package mobile

import (
	"accupro/backend/internal/handlers"
	"encoding/hex"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

var mu sync.Mutex
var engine *handlers.Engine

// Init must be called once with a 32-byte random key wrapped by Android Keystore.
// The supplied device ID must be derived from Settings.Secure.ANDROID_ID.
// publicKeyHex remains in the gomobile ABI for compatibility; release builds use the embedded key.
func Init(directory, deviceID, keyHex, publicKeyHex string) error {
	_ = publicKeyHex
	mu.Lock()
	defer mu.Unlock()
	if engine != nil {
		return errors.New("already initialized")
	}
	key, e := hex.DecodeString(keyHex)
	if e != nil {
		return e
	}
	legacy, e := legacyDatabasePresent(directory)
	if e != nil {
		return e
	}
	// Separate Go ciphertext from old SQLCipher files; never rename or delete originals.
	engine, e = handlers.New(filepath.Join(directory, "files", "accupro-go-v22"), deviceID, key, embeddedLicensePublicKeyHex())
	if e != nil {
		return e
	}
	if e = engine.RequireLegacyImport(legacy); e != nil {
		engine.Store.Close()
		engine = nil
	}
	return e
}

// Scan the app's PRIVATE data root, including nested Tauri app_data_dir paths.
// A failed scan aborts initialization rather than silently displaying a blank ledger.
func legacyDatabasePresent(root string) (bool, error) {
	found := false
	err := filepath.WalkDir(root, func(path string, entry os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		rel, e := filepath.Rel(root, path)
		if e != nil {
			return e
		}
		if strings.Count(rel, string(os.PathSeparator)) > 8 {
			if entry.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		if !entry.IsDir() && (entry.Name() == "accupro.sqlite3" || entry.Name() == "accounting.sqlite3") {
			found = true
		}
		return nil
	})
	if os.IsNotExist(err) {
		return false, nil
	}
	return found, err
}
func Invoke(cmd, args string) (string, error) {
	mu.Lock()
	defer mu.Unlock()
	if engine == nil {
		return "", errors.New("backend not initialized")
	}
	b, e := engine.Invoke(cmd, []byte(args))
	return string(b), e
}

// Called only after Android BiometricPrompt reports success.
func BiometricSet(pin string, enabled bool) (string, error) {
	mu.Lock()
	defer mu.Unlock()
	if engine == nil {
		return "", errors.New("backend not initialized")
	}
	if err := engine.NativeBiometricSet(pin, enabled); err != nil {
		return "", err
	}
	v, err := engine.Invoke("get_security_status", []byte(`{}`))
	return string(v), err
}
func BiometricUnlock() (string, error) {
	mu.Lock()
	defer mu.Unlock()
	if engine == nil {
		return "", errors.New("backend not initialized")
	}
	if err := engine.NativeBiometricUnlock(); err != nil {
		return "", err
	}
	v, err := engine.Invoke("get_security_status", []byte(`{}`))
	return string(v), err
}

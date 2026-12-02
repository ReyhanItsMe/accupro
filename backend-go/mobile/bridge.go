// Package mobile exposes primitive-only signatures suitable for gomobile bind.
package mobile

import (
	"accupro/backend/internal/handlers"
	"encoding/hex"
	"errors"
	"sync"
)

var mu sync.Mutex
var engine *handlers.Engine

// Init must be called once with a 32-byte random key wrapped by Android Keystore.
// The supplied device ID must be derived from Settings.Secure.ANDROID_ID.
func Init(directory, deviceID, keyHex, publicKeyHex string) error {
	mu.Lock()
	defer mu.Unlock()
	if engine != nil {
		return errors.New("already initialized")
	}
	key, e := hex.DecodeString(keyHex)
	if e != nil {
		return e
	}
	engine, e = handlers.New(directory, deviceID, key, publicKeyHex)
	return e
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

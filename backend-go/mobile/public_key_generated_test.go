//go:build accupro_release_key

package mobile

import (
	"encoding/hex"
	"testing"
)

func TestEmbeddedLicensePublicKeyIsAValidEd25519Length(t *testing.T) {
	key, err := hex.DecodeString(embeddedLicensePublicKeyHex())
	if err != nil {
		t.Fatalf("embedded public key did not decode as hex: %v", err)
	}
	if len(key) != 32 {
		t.Fatalf("embedded public key has %d bytes, want 32", len(key))
	}
}

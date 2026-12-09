//go:build accupro_release_key

package mobile

import "encoding/hex"

// The release build embeds only XOR-obfuscated bytes in the Go binary.
func embeddedLicensePublicKeyHex() string {
	key := make([]byte, len(embeddedLicensePublicKeyXOR))
	for i, value := range embeddedLicensePublicKeyXOR {
		key[i] = value ^ generatedLicensePublicKeyXORMask
	}
	return hex.EncodeToString(key)
}

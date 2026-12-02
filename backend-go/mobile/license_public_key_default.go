//go:build !accupro_release_key

package mobile

// Local and test builds without a generated key fail closed during Init.
func embeddedLicensePublicKeyHex() string {
	return ""
}

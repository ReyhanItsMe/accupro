package services

import "testing"

func TestDevDeviceIdentityIsStable(t *testing.T) {
	dir := t.TempDir()
	id, e := DevDeviceID(dir)
	if e != nil || !devicePattern.MatchString(id) {
		t.Fatalf("new dev identity: %q %v", id, e)
	}
	again, e := DevDeviceID(dir)
	if e != nil || again != id {
		t.Fatalf("dev identity changed: %q %q %v", id, again, e)
	}
}

package mobile

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLegacyDetectorPreservesNestedPrivateDatabase(t *testing.T) {
	root := t.TempDir()
	dir := filepath.Join(root, "files", "com.prixmastudio.accupro")
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	old := filepath.Join(dir, "accupro.sqlite3")
	data := []byte("encrypted SQLCipher - never modify")
	if err := os.WriteFile(old, data, 0600); err != nil {
		t.Fatal(err)
	}
	found, err := legacyDatabasePresent(root)
	if err != nil || !found {
		t.Fatalf("missed old database: %v %v", found, err)
	}
	got, err := os.ReadFile(old)
	if err != nil || string(got) != string(data) {
		t.Fatal("old database changed")
	}
	if err := os.Remove(old); err != nil {
		t.Fatal(err)
	}
	found, err = legacyDatabasePresent(root)
	if err != nil || found {
		t.Fatalf("false detection: %v %v", found, err)
	}
}

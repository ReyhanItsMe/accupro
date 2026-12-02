package db

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func TestRefusesOldDatabaseWithoutDeletingIt(t *testing.T) {
	dir := t.TempDir()
	old := filepath.Join(dir, "accupro.sqlite3")
	original := []byte("encrypted legacy database - preserve me")
	if e := os.WriteFile(old, original, 0600); e != nil {
		t.Fatal(e)
	}
	if _, e := New(dir, bytes.Repeat([]byte{1}, 32)); e == nil {
		t.Fatal("incompatible legacy database silently replaced")
	}
	b, e := os.ReadFile(old)
	if e != nil || !bytes.Equal(b, original) {
		t.Fatal("legacy file modified")
	}
	if _, e = os.Stat(filepath.Join(dir, "accupro-go-v21.enc")); !os.IsNotExist(e) {
		t.Fatal("created new database beside old")
	}
}

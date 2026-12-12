package services

import (
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"accupro/backend/internal/db"
)

func countPrefix(t *testing.T, dir, prefix string) int {
	t.Helper()
	names, e := ListBackup(dir)
	if e != nil {
		t.Fatal(e)
	}
	n := 0
	for _, name := range names {
		if strings.HasPrefix(name, prefix) {
			n++
		}
	}
	return n
}

func TestAutoBackupKeepsNewestAutoBackupsAndNeverDeletesManual(t *testing.T) {
	dir := t.TempDir()
	s, e := db.New(dir, bytes.Repeat([]byte{7}, 32))
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	key := bytes.Repeat([]byte{7}, 32)
	if _, e := SaveBackup(s.DB, dir, key); e != nil {
		t.Fatal(e)
	}
	for i := 0; i < AutoBackupKeep+3; i++ {
		if _, e := SaveAutoBackup(s.DB, dir, key); e != nil {
			t.Fatal(e)
		}
	}
	if got := countPrefix(t, dir, autoBackupPrefix); got != AutoBackupKeep {
		t.Fatalf("cadangan otomatis = %d, ingin %d", got, AutoBackupKeep)
	}
	if got := countPrefix(t, dir, "accupro-secure-backup-"); got != AutoBackupKeep+1 {
		t.Fatalf("cadangan total = %d; cadangan manual harus tetap ada", got)
	}
}

func TestPruneAutoBackupsIsNoOpBelowLimit(t *testing.T) {
	dir := t.TempDir()
	if e := os.MkdirAll(filepath.Join(BackupDir(dir)), 0o755); e != nil {
		t.Fatal(e)
	}
	if e := PruneAutoBackups(dir, AutoBackupKeep); e != nil {
		t.Fatal(e)
	}
	if got := countPrefix(t, dir, autoBackupPrefix); got != 0 {
		t.Fatalf("tanpa cadangan, hasil harus 0, dapat %d", got)
	}
}

func TestAutoBackupNameStillPassesRestoreValidation(t *testing.T) {
	name := autoBackupPrefix + "20261212T120000Z-" + strings.Repeat("a", 36) + ".apbak"
	if !strings.HasPrefix(name, "accupro-secure-backup-") || !strings.HasSuffix(name, ".apbak") || len(name) > 130 {
		t.Fatal("nama cadangan otomatis ditolak validasi restore")
	}
}

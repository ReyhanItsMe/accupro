package handlers

import (
	"accupro/backend/internal/services"
	"bytes"
	"encoding/json"
	"strings"
	"testing"
)

func TestLegacyGateRequiresAuthenticatedPortableImportAndPersists(t *testing.T) {
	key := bytes.Repeat([]byte{7}, 32)
	dir := t.TempDir()
	id := "AP-12345678"
	source, e := New(t.TempDir(), id, key)
	if e != nil {
		t.Fatal(e)
	}
	exported, e := source.Invoke("export_portable_database", nil)
	if e != nil {
		t.Fatal(e)
	}
	var backup services.PortableExport
	if e = json.Unmarshal(exported, &backup); e != nil {
		t.Fatal(e)
	}
	dest, e := New(dir, id, key)
	if e != nil {
		t.Fatal(e)
	}
	if e = dest.RequireLegacyImport(true); e != nil {
		t.Fatal(e)
	}
	if _, e = dest.Invoke("get_accounts", nil); e == nil || !strings.Contains(e.Error(), "LEGACY_MIGRATION_REQUIRED") {
		t.Fatalf("financial reads not blocked: %v", e)
	}
	bad := mustJSON(map[string]any{"payload": map[string]string{"encrypted_data": backup.EncryptedData, "recovery_code": "AAAAAAAAAAAAAAAAAAAAAAAA"}})
	if _, e = dest.Invoke("import_portable_database", bad); e == nil {
		t.Fatal("accepted wrong recovery code")
	}
	status, _ := dest.Invoke("get_migration_status", nil)
	if !bytes.Contains(status, []byte(`"required":true`)) {
		t.Fatal("gate cleared on failure")
	}
	good := mustJSON(map[string]any{"payload": map[string]string{"encrypted_data": backup.EncryptedData, "recovery_code": backup.RecoveryCode}})
	if _, e = dest.Invoke("import_portable_database", good); e != nil {
		t.Fatal(e)
	}
	if _, e = dest.Invoke("get_accounts", nil); e != nil {
		t.Fatal(e)
	}
	dest.Store.Close()
	dest, e = New(dir, id, key)
	if e != nil {
		t.Fatal(e)
	}
	if e = dest.RequireLegacyImport(true); e != nil || dest.MigrationPending {
		t.Fatalf("marker not persisted: %v", e)
	}
}

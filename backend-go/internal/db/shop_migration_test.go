package db

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func testKey() []byte { return bytes.Repeat([]byte{31}, 32) }

func userVersion(t *testing.T, s *Store) int {
	t.Helper()
	var v int
	if err := s.DB.QueryRow("PRAGMA user_version").Scan(&v); err != nil {
		t.Fatal(err)
	}
	return v
}

// snapshotRows renders non-cashier data so an upgrade can be compared byte for byte.
func snapshotRows(t *testing.T, s *Store) string {
	t.Helper()
	var b strings.Builder
	for _, q := range []string{
		"SELECT id,reference_no,transaction_date,description,created_at FROM journals ORDER BY id",
		"SELECT id,journal_id,account_id,debit,credit,memo FROM journal_entries ORDER BY id",
		"SELECT id,code,name,category,normal_balance,is_active FROM accounts WHERE code NOT IN ('1301','2202','4102','5105','5106','5107') ORDER BY code",
		"SELECT key,value FROM app_settings WHERE key NOT LIKE 'shop.%' ORDER BY key",
	} {
		rows, err := s.DB.Query(q)
		if err != nil {
			t.Fatal(err)
		}
		cols, _ := rows.Columns()
		for rows.Next() {
			vals := make([]any, len(cols))
			ptrs := make([]any, len(cols))
			for i := range vals {
				ptrs[i] = &vals[i]
			}
			if err := rows.Scan(ptrs...); err != nil {
				rows.Close()
				t.Fatal(err)
			}
			fmt.Fprintf(&b, "%v\n", vals)
		}
		if err := rows.Err(); err != nil {
			t.Fatal(err)
		}
		rows.Close()
		b.WriteString("--\n")
	}
	return b.String()
}

func TestFreshDatabaseReachesV16WithCashierAccounts(t *testing.T) {
	dir := t.TempDir()
	s, err := New(dir, testKey())
	if err != nil {
		t.Fatal(err)
	}
	if v := userVersion(t, s); v != 16 {
		t.Fatalf("user_version=%d want 16", v)
	}
	var accounts int
	if err := s.DB.QueryRow("SELECT count(*) FROM accounts").Scan(&accounts); err != nil {
		t.Fatal(err)
	}
	if accounts != 8 {
		t.Fatalf("fresh accounts=%d want the unchanged 8 default accounts", accounts)
	}
	if err := EnsureShopAccounts(s.DB); err != nil {
		t.Fatal(err)
	}
	if err := s.DB.QueryRow("SELECT count(*) FROM accounts").Scan(&accounts); err != nil {
		t.Fatal(err)
	}
	if accounts != 14 {
		t.Fatalf("after cashier setup accounts=%d want 14 (8 default + 6 cashier)", accounts)
	}
	var mapping string
	if err := s.DB.QueryRow("SELECT value FROM app_settings WHERE key='shop.accounts.v1'").Scan(&mapping); err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{`"inventory":{"code":"1301"`, `"cogs":{"code":"5107"`, `"vat_output":{"code":"2201"`, `"other_revenue":{"code":"4102"`, `"cash_shortage":{"code":"5105"`, `"stock_variance":{"code":"5106"`} {
		if !strings.Contains(mapping, want) {
			t.Fatalf("account map %s missing %s", mapping, want)
		}
	}
	var rate int
	var enabled int
	if err := s.DB.QueryRow("SELECT rate_bps,enabled FROM shop_tax_rules WHERE id='shop-tax-unconfigured'").Scan(&rate, &enabled); err != nil {
		t.Fatal(err)
	}
	if rate != 0 || enabled != 0 {
		t.Fatalf("PPN must default off with rate 0, got rate=%d enabled=%d", rate, enabled)
	}
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	// A newer schema must still be refused rather than silently downgraded.
	s, err = New(dir, testKey())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.DB.Exec("PRAGMA user_version=17"); err != nil {
		t.Fatal(err)
	}
	if err := s.Persist(); err != nil {
		t.Fatal(err)
	}
	s.Close()
	if _, err := New(dir, testKey()); err == nil || !strings.Contains(err.Error(), "future schema 17") {
		t.Fatalf("future schema accepted: %v", err)
	}
}

func TestUpgradeFromV15KeepsDataAndWritesOneBackup(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "accupro-go-v21.enc")
	s, err := New(dir, testKey())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.DB.Exec(`INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES('j-keep','KEEP-1','2026-01-01','Saldo awal','2026-01-01T00:00:00Z')`); err != nil {
		t.Fatal(err)
	}
	if _, err := s.DB.Exec(`INSERT INTO journal_entries(id,journal_id,account_id,debit,credit) SELECT 'e-keep-1','j-keep',id,1000,0 FROM accounts WHERE code='1101'`); err != nil {
		t.Fatal(err)
	}
	if _, err := s.DB.Exec(`INSERT INTO journal_entries(id,journal_id,account_id,debit,credit) SELECT 'e-keep-2','j-keep',id,0,1000 FROM accounts WHERE code='3101'`); err != nil {
		t.Fatal(err)
	}
	// Recreate the v15 state: drop only the additive cashier objects and seeds, then rewind the version.
	if _, err := s.DB.Exec("PRAGMA foreign_keys=OFF"); err != nil {
		t.Fatal(err)
	}
	rows, err := s.DB.Query("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'shop_%'")
	if err != nil {
		t.Fatal(err)
	}
	var tables []string
	for rows.Next() {
		var n string
		rows.Scan(&n)
		tables = append(tables, n)
	}
	rows.Close()
	for _, n := range tables {
		if _, err := s.DB.Exec("DROP TABLE " + n); err != nil {
			t.Fatal(err)
		}
	}
	for _, q := range []string{
		"DELETE FROM app_settings WHERE key LIKE 'shop.%'",
		"DELETE FROM accounts WHERE code IN ('2201','4102','5105','5106')",
		// A user's own account already sits on the preferred code; the seed must not reuse or touch it.
		"INSERT INTO accounts(id,code,name,category,normal_balance,is_active) VALUES('user-2201','2201','Hutang Lain','LIABILITY','CREDIT',1)",
		"PRAGMA user_version=15",
	} {
		if _, err := s.DB.Exec(q); err != nil {
			t.Fatal(err)
		}
	}
	before := snapshotRows(t, s)
	if err := s.Persist(); err != nil {
		t.Fatal(err)
	}
	s.Close()
	original, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}

	up, err := New(dir, testKey())
	if err != nil {
		t.Fatalf("upgrade failed: %v", err)
	}
	if err := EnsureShopAccounts(up.DB); err != nil {
		t.Fatalf("cashier account setup failed: %v", err)
	}
	bak, err := os.ReadFile(path + ".pre-v16.bak")
	if err != nil {
		t.Fatalf("pre-v16 backup missing: %v", err)
	}
	if !bytes.Equal(bak, original) {
		t.Fatal("backup is not the byte-identical pre-migration file")
	}
	if v := userVersion(t, up); v != 16 {
		t.Fatalf("user_version=%d want 16", v)
	}
	if after := snapshotRows(t, up); after != before {
		t.Fatalf("v15 data changed during upgrade\nbefore:\n%s\nafter:\n%s", before, after)
	}
	var mapping string
	if err := up.DB.QueryRow("SELECT value FROM app_settings WHERE key='shop.accounts.v1'").Scan(&mapping); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(mapping, `"vat_output":{"code":"2202"`) {
		t.Fatalf("user account on 2201 was not respected: %s", mapping)
	}
	var userName string
	if err := up.DB.QueryRow("SELECT name FROM accounts WHERE code='2201'").Scan(&userName); err != nil || userName != "Hutang Lain" {
		t.Fatalf("user account 2201 altered: %q %v", userName, err)
	}
	var accountsAfterUpgrade int
	if err := up.DB.QueryRow("SELECT count(*) FROM accounts").Scan(&accountsAfterUpgrade); err != nil {
		t.Fatal(err)
	}
	up.Close()

	// Reopening an upgraded database is a no-op: no second seed, no backup overwrite.
	again, err := New(dir, testKey())
	if err != nil {
		t.Fatalf("second open failed: %v", err)
	}
	defer again.Close()
	if err := EnsureShopAccounts(again.DB); err != nil {
		t.Fatalf("second account setup failed: %v", err)
	}
	bak2, err := os.ReadFile(path + ".pre-v16.bak")
	if err != nil || !bytes.Equal(bak2, original) {
		t.Fatal("backup was overwritten on a later open")
	}
	var accountsAgain int
	if err := again.DB.QueryRow("SELECT count(*) FROM accounts").Scan(&accountsAgain); err != nil {
		t.Fatal(err)
	}
	if accountsAgain != accountsAfterUpgrade {
		t.Fatalf("second open changed account count %d -> %d", accountsAfterUpgrade, accountsAgain)
	}
}

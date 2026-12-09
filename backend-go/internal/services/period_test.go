package services

import (
	"accupro/backend/internal/db"
	"accupro/backend/internal/models"
	"bytes"
	"testing"
)

func TestWorksheetCloseAndEquity(t *testing.T) {
	s, e := db.New(t.TempDir(), bytes.Repeat([]byte{13}, 32))
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	c := s.DB
	id := func(code string) string {
		var x string
		if e := c.QueryRow("SELECT id FROM accounts WHERE code=?", code).Scan(&x); e != nil {
			t.Fatal(e)
		}
		return x
	}
	cash, revenue, expense, equity := id("1101"), id("4101"), id("5101"), id("3101")
	journal := func(date, desc string, lines ...models.CreateEntry) {
		t.Helper()
		if _, e := CreateJournal(c, date, desc, lines); e != nil {
			t.Fatal(e)
		}
	}
	journal("2026-01-05", "Owner capital", models.CreateEntry{AccountID: cash, Debit: 1000}, models.CreateEntry{AccountID: equity, Credit: 1000})
	journal("2026-01-06", "Sale", models.CreateEntry{AccountID: cash, Debit: 400}, models.CreateEntry{AccountID: revenue, Credit: 400})
	adjustment := []models.CreateEntry{{AccountID: expense, Debit: 100}, {AccountID: cash, Credit: 100}}
	pre, e := Trial(c, "2026-01-31", "PRE")
	if e != nil {
		t.Fatal(e)
	}
	p, e := PreviewAdjustment(c, "2026-01-20", "Accrual", adjustment)
	if e != nil {
		t.Fatal(e)
	}
	if _, e = PostAdjustment(c, p.Date, p.Description, "dedupe-key-01", "wrong", adjustment); e == nil {
		t.Fatal("accepted changed preview")
	}
	if _, e = PostAdjustment(c, p.Date, p.Description, "dedupe-key-01", p.Fingerprint, adjustment); e != nil {
		t.Fatal(e)
	}
	if _, e = PostAdjustment(c, p.Date, p.Description, "dedupe-key-01", p.Fingerprint, adjustment); e == nil {
		t.Fatal("duplicate posted")
	}
	post, e := Trial(c, "2026-01-31", "POST")
	if e != nil || post.TotalDebit != post.TotalCredit {
		t.Fatalf("trial pre=%+v post=%+v err=%v", pre, post, e)
	}
	for i, r := range pre.Rows {
		if r.AccountID == expense && (r.Debit != 0 || post.Rows[i].Debit != 100) {
			t.Fatalf("adjustment stage incorrect: pre=%+v post=%+v", r, post.Rows[i])
		}
	}
	closing, e := PreviewClose(c, "2026-01", equity)
	if e != nil || closing.Profit != 300 {
		t.Fatalf("preview=%+v err=%v", closing, e)
	}
	if _, e = PostClose(c, "2026-01", equity, "bad"); e == nil {
		t.Fatal("accepted wrong preview")
	}
	if _, e = PostClose(c, "2026-01", equity, closing.Fingerprint); e != nil {
		t.Fatal(e)
	}
	if _, e = PostClose(c, "2026-01", equity, closing.Fingerprint); e == nil {
		t.Fatal("duplicate close")
	}
	if _, e = CreateJournal(c, "2026-01-22", "backdate", []models.CreateEntry{{AccountID: cash, Debit: 1}, {AccountID: equity, Credit: 1}}); e == nil {
		t.Fatal("backdated journal accepted")
	}
	statement, e := EquityChanges(c, "2026-01-01", "2026-01-31")
	if e != nil || statement.Opening != 0 || statement.CapitalMovement != 1000 || statement.NetProfit != 300 || statement.Ending != 1300 {
		t.Fatalf("equity=%+v err=%v", statement, e)
	}
	after, e := Trial(c, "2026-01-31", "POST")
	if e != nil || after.TotalDebit != post.TotalDebit {
		t.Fatalf("closing changed trial: %+v %v", after, e)
	}
	report, e := Report(c, "BALANCE_SHEET", "", "2026-01-31")
	if e != nil || report.Assets != 1300 || report.Equity != 1300 {
		t.Fatalf("report=%+v err=%v", report, e)
	}
	income, e := Report(c, "PROFIT_LOSS", "2026-01-01", "2026-01-31")
	if e != nil || income.NetProfit != 300 {
		t.Fatalf("closing erased income: %+v %v", income, e)
	}
}
func TestAdditiveV4UpgradePreservesJournal(t *testing.T) {
	dir := t.TempDir()
	key := bytes.Repeat([]byte{16}, 32)
	s, e := db.New(dir, key)
	if e != nil {
		t.Fatal(e)
	}
	var cash, equity string
	if e = s.DB.QueryRow("SELECT id FROM accounts WHERE code='1101'").Scan(&cash); e != nil {
		t.Fatal(e)
	}
	if e = s.DB.QueryRow("SELECT id FROM accounts WHERE code='3101'").Scan(&equity); e != nil {
		t.Fatal(e)
	}
	j, e := CreateJournal(s.DB, "2026-01-01", "untouched", []models.CreateEntry{{AccountID: cash, Debit: 100}, {AccountID: equity, Credit: 100}})
	if e != nil {
		t.Fatal(e)
	}
	// Reconstruct the pre-v5 schema image without touching journals or entries.
	if _, e = s.DB.Exec(`DROP TABLE depreciation_postings; DROP TABLE fixed_assets; DROP TABLE inventory_movements; DROP TABLE inventory_layers; DROP TABLE inventory_items; DROP TABLE payroll_runs; DROP TABLE employees; DROP TABLE petty_cash_events; DROP TABLE bank_reconciliations; DROP TABLE bank_clearings; DROP TABLE open_item_payments; DROP TABLE open_items; DROP TABLE budgets; DROP TABLE account_group_links; DROP TABLE account_groups; DROP TABLE period_closures; DROP TABLE trash_journal_links; DROP TABLE trash_items; DROP TABLE trash_settings; DROP TABLE journal_tags; PRAGMA user_version=4;`); e != nil {
		t.Fatal(e)
	}
	if e = s.Persist(); e != nil {
		t.Fatal(e)
	}
	s.Close()
	restored, e := db.New(dir, key)
	if e != nil {
		t.Fatal(e)
	}
	defer restored.Close()
	var n int
	if e = restored.DB.QueryRow("SELECT count(*) FROM journal_entries WHERE journal_id=?", j.ID).Scan(&n); e != nil || n != 2 {
		t.Fatalf("lost old entries: %d %v", n, e)
	}
	if e = restored.DB.QueryRow("PRAGMA user_version").Scan(&n); e != nil || n != 16 {
		t.Fatalf("upgrade version=%d %v", n, e)
	}
	if e = restored.DB.QueryRow("SELECT count(*) FROM journal_tags").Scan(&n); e != nil || n != 0 {
		t.Fatalf("unexpected tags=%d %v", n, e)
	}
}

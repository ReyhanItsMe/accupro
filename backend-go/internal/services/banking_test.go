package services

import (
	"accupro/backend/internal/db"
	"accupro/backend/internal/models"
	"bytes"
	"testing"
)

func TestBankReconciliationAndPettyCash(t *testing.T) {
	s, e := db.New(t.TempDir(), bytes.Repeat([]byte{22}, 32))
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	id := func(code string) string {
		var x string
		if err := s.DB.QueryRow("SELECT id FROM accounts WHERE code=?", code).Scan(&x); err != nil {
			t.Fatal(err)
		}
		return x
	}
	bank, revenue, expense := id("1102"), id("4101"), id("5101")
	if _, e = CreateJournal(s.DB, "2026-04-01", "Bank sale", []models.CreateEntry{{AccountID: bank, Debit: 1000}, {AccountID: revenue, Credit: 1000}}); e != nil {
		t.Fatal(e)
	}
	p, e := PreviewBank(s.DB, "2026-04-30", 1000)
	if e != nil || p.Difference != 1000 || len(p.Entries) != 1 {
		t.Fatalf("preview=%+v %v", p, e)
	}
	if _, e = ClearBank(s.DB, p.Entries[0].EntryID, "2026-04-05", true); e != nil {
		t.Fatal(e)
	}
	p, e = PreviewBank(s.DB, "2026-04-30", 1000)
	if e != nil || p.Difference != 0 {
		t.Fatalf("cleared=%+v %v", p, e)
	}
	if _, e = PostBank(s.DB, p.AsOf, p.Statement, "wrong"); e == nil {
		t.Fatal("changed preview")
	}
	if _, e = PostBank(s.DB, p.AsOf, p.Statement, p.Fingerprint); e != nil {
		t.Fatal(e)
	}
	if _, e = ClearBank(s.DB, p.Entries[0].EntryID, "2026-04-05", false); e == nil {
		t.Fatal("clearing after reconciliation")
	}
	if _, e = CreateJournal(s.DB, "2026-04-10", "Backdated bank", []models.CreateEntry{{AccountID: bank, Credit: 1}, {AccountID: expense, Debit: 1}}); e == nil {
		t.Fatal("reconciled bank modified")
	}
	if _, e = CreateAccount(s.DB, models.Account{Code: "1103", Name: "Kas Kecil", Category: "ASSET", NormalBalance: "DEBIT"}); e != nil {
		t.Fatal(e)
	}
	petty := id("1103")
	if _, e = PostPetty(s.DB, "FUND", "2026-05-01", "Seed petty cash", bank, "", "fund-unique-1", 200); e != nil {
		t.Fatal(e)
	}
	if _, e = PostPetty(s.DB, "EXPENSE", "2026-05-02", "Pens", "", expense, "expense-unique-1", 80); e != nil {
		t.Fatal(e)
	}
	if _, e = PostPetty(s.DB, "EXPENSE", "2026-05-02", "Too much", "", expense, "expense-unique-2", 121); e == nil {
		t.Fatal("overdraft")
	}
	if _, e = PostPetty(s.DB, "FUND", "2026-05-01", "Duplicate", bank, "", "fund-unique-1", 200); e == nil {
		t.Fatal("duplicate fund")
	}
	var balance int64
	rows, e := Balances(s.DB, "", "2026-05-31")
	if e != nil {
		t.Fatal(e)
	}
	for _, r := range rows {
		if r.AccountID == petty {
			balance = r.Balance
		}
	}
	if balance != 120 {
		t.Fatalf("petty balance %d", balance)
	}
}

package services

import (
	"accupro/backend/internal/db"
	"accupro/backend/internal/models"
	"bytes"
	"testing"
)

func TestBudgetAndRatiosAcrossClosing(t *testing.T) {
	s, e := db.New(t.TempDir(), bytes.Repeat([]byte{8}, 32))
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	id := func(code string) string {
		var x string
		if e := s.DB.QueryRow("SELECT id FROM accounts WHERE code=?", code).Scan(&x); e != nil {
			t.Fatal(e)
		}
		return x
	}
	cash, revenue, expense, equity := id("1101"), id("4101"), id("5101"), id("3101")
	if _, e = CreateJournal(s.DB, "2026-02-01", "Capital", []models.CreateEntry{{AccountID: cash, Debit: 1000}, {AccountID: equity, Credit: 1000}}); e != nil {
		t.Fatal(e)
	}
	if _, e = CreateJournal(s.DB, "2026-02-02", "Sale", []models.CreateEntry{{AccountID: cash, Debit: 500}, {AccountID: revenue, Credit: 500}}); e != nil {
		t.Fatal(e)
	}
	if _, e = CreateJournal(s.DB, "2026-02-03", "Expense", []models.CreateEntry{{AccountID: expense, Debit: 100}, {AccountID: cash, Credit: 100}}); e != nil {
		t.Fatal(e)
	}
	if _, e = SetBudget(s.DB, "2026-02", expense, 80); e != nil {
		t.Fatal(e)
	}
	if _, e = SetBudget(s.DB, "2026-02", revenue, 600); e != nil {
		t.Fatal(e)
	}
	if _, e = SetBudget(s.DB, "2026-02", cash, 1); e == nil {
		t.Fatal("non-P&L account budgeted")
	}
	p, e := PreviewClose(s.DB, "2026-02", equity)
	if e != nil {
		t.Fatal(e)
	}
	if _, e = PostClose(s.DB, "2026-02", equity, p.Fingerprint); e != nil {
		t.Fatal(e)
	}
	budgets, e := Budgets(s.DB, "2026-02")
	if e != nil || len(budgets) != 2 {
		t.Fatalf("budgets=%+v %v", budgets, e)
	}
	for _, r := range budgets {
		if r.Category == "REVENUE" && r.Actual != 500 || r.Category == "EXPENSE" && r.Actual != 100 {
			t.Fatalf("closing changed actual %+v", r)
		}
	}
	ratios, e := FinancialRatios(s.DB, "2026-02")
	if e != nil || ratios.NetProfit != 400 || ratios.Assets != 1400 || ratios.NetMargin == nil || *ratios.NetMargin != 80 {
		t.Fatalf("ratios=%+v %v", ratios, e)
	}
}

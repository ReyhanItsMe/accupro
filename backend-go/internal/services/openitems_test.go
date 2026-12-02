package services

import (
	"accupro/backend/internal/db"
	"bytes"
	"testing"
)

func TestOpenItemsAgingPartialPaymentAtomic(t *testing.T) {
	s, e := db.New(t.TempDir(), bytes.Repeat([]byte{9}, 32))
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
	cash, revenue, expense := id("1101"), id("4101"), id("5101")
	v, e := CreateOpenItem(s.DB, "AR", "Buyer", "2026-03-01", "2026-03-10", "Invoice", revenue, "invoice-unique", 1000)
	if e != nil {
		t.Fatal(e)
	}
	item := v.(map[string]string)["id"]
	if _, e = CreateOpenItem(s.DB, "AR", "Buyer", "2026-03-01", "2026-03-10", "Invoice", revenue, "invoice-unique", 1000); e == nil {
		t.Fatal("duplicate posted")
	}
	if _, e = PayOpenItem(s.DB, item, "2026-03-11", cash, "payment-unique", 1200); e == nil {
		t.Fatal("overpaid")
	}
	if _, e = PayOpenItem(s.DB, item, "2026-03-11", cash, "payment-unique", 400); e != nil {
		t.Fatal(e)
	}
	if _, e = PayOpenItem(s.DB, item, "2026-03-11", cash, "payment-unique", 400); e == nil {
		t.Fatal("duplicate payment")
	}
	list, e := ListOpenItems(s.DB, "AR", "2026-04-15")
	if e != nil || len(list.Items) != 1 || list.Items[0].Outstanding != 600 || list.Aging.Days31to60 != 600 || list.UnlinkedDifference != 0 {
		t.Fatalf("aging=%+v %v", list, e)
	}
	if _, e = CreateOpenItem(s.DB, "AP", "Vendor", "2026-03-01", "2026-03-05", "Bill", expense, "bill-unique-01", 300); e != nil {
		t.Fatal(e)
	}
	report, e := Report(s.DB, "BALANCE_SHEET", "", "2026-03-31")
	if e != nil || report.Assets != 1000 || report.Liabilities != 300 || report.NetProfit != 700 {
		t.Fatalf("journal integration=%+v %v", report, e)
	}
}

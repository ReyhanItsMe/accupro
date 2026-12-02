package services

import (
	"accupro/backend/internal/db"
	"accupro/backend/internal/models"
	"bytes"
	"testing"
)

func TestPayrollJournalAndNoDuplicateMonth(t *testing.T) {
	s, e := db.New(t.TempDir(), bytes.Repeat([]byte{19}, 32))
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	employee, e := AddEmployee(s.DB, "Sari")
	if e != nil {
		t.Fatal(e)
	}
	get := func(code string) string {
		var x string
		if err := s.DB.QueryRow("SELECT id FROM accounts WHERE code=?", code).Scan(&x); err != nil {
			t.Fatal(err)
		}
		return x
	}
	expense, cash := get("5101"), get("1101")
	liability, e := CreateAccount(s.DB, models.Account{Code: "2201", Name: "Utang PPh 21", Category: "LIABILITY", NormalBalance: "CREDIT"})
	if e != nil {
		t.Fatal(e)
	}
	if _, e = PostPayroll(s.DB, employee.ID, "2026-07", "2026-07-31", expense, cash, liability.ID, "", "payroll-unique-1", 1000, 100, 0, 50); e != nil {
		t.Fatal(e)
	}
	if _, e = PostPayroll(s.DB, employee.ID, "2026-07", "2026-07-31", expense, cash, liability.ID, "", "payroll-unique-2", 1000, 100, 0, 50); e == nil {
		t.Fatal("duplicate employee/month")
	}
	history, e := PayrollHistory(s.DB)
	if e != nil || len(history) != 1 || history[0].Net != 1050 {
		t.Fatalf("history=%+v %v", history, e)
	}
	report, e := Report(s.DB, "BALANCE_SHEET", "", "2026-07-31")
	if e != nil || report.Assets != -1050 || report.Liabilities != 50 || report.NetProfit != -1100 {
		t.Fatalf("payroll posting=%+v %v", report, e)
	}
}

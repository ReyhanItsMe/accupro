package services

import (
	"accupro/backend/internal/db"
	"accupro/backend/internal/models"
	"bytes"
	"encoding/json"
	"fmt"
	"testing"
)

func testStore(t *testing.T) *db.Store {
	t.Helper()
	s, e := db.New(t.TempDir(), bytes.Repeat([]byte{24}, 32))
	if e != nil {
		t.Fatal(e)
	}
	t.Cleanup(func() { s.Close() })
	return s
}
func account(t *testing.T, s *db.Store, code string) string {
	t.Helper()
	var id string
	if e := s.DB.QueryRow("SELECT id FROM accounts WHERE code=?", code).Scan(&id); e != nil {
		t.Fatal(e)
	}
	return id
}
func TestUMKMAnnualCumulativeAndCrossing(t *testing.T) {
	s := testStore(t)
	prior := int64(100000000)
	year := 2026
	if e := SaveTaxBusiness(s.DB, TaxBusiness{TaxpayerType: "orang pribadi", PriorTurnover: &prior, FirstYear: &year, TaxYear: 2026, Eligible: true}); e != nil {
		t.Fatal(e)
	}
	tests := []struct{ gross, taxable, tax int64 }{{300000000, 0, 0}, {200000000, 0, 0}, {100000000, 100000000, 500000}, {4300000000, 4300000000, 21500000}}
	for i, tc := range tests {
		month := fmt.Sprintf("2026-%02d", i+1)
		p, e := PreviewUMKM(s.DB, month, tc.gross)
		if e != nil {
			t.Fatal(e)
		}
		if p.Taxable != tc.taxable || p.Tax != tc.tax {
			t.Fatalf("month %s %+v", month, p)
		}
		if i == 3 && p.Warning == "" {
			t.Fatal("no 4.8bn warning")
		}
		_, e = PostUMKM(s.DB, month, tc.gross, month+"-25", account(t, s, "5101"), account(t, s, "2101"), fmt.Sprintf("umkm-key-%d", i))
		if e != nil {
			t.Fatal(e)
		}
	}
	if _, e := PreviewUMKM(s.DB, "2026-04", 1); e == nil {
		t.Fatal("duplicate allowed")
	}
	if _, e := PreviewUMKM(s.DB, "2026-06", 1); e == nil {
		t.Fatal("missing May allowed")
	}
}
func TestTERBoundariesAndDecemberArticle17(t *testing.T) {
	s := testStore(t)
	emp, e := AddEmployee(s.DB, "Sari")
	if e != nil {
		t.Fatal(e)
	}
	if e = SetEmployeeTaxYearProfile(s.DB, emp.ID, 2026, "K/0", 1, 12); e != nil {
		t.Fatal(e)
	}
	low, e := PreviewPayrollTax(s.DB, emp.ID, "2026-01", 5400000, 0, 0)
	if e != nil || low.Tax != 0 {
		t.Fatalf("TER zero %+v %v", low, e)
	}
	high, e := PreviewPayrollTax(s.DB, emp.ID, "2026-01", 10000000, 0, 100000)
	if e != nil || high.Tax != 200000 || high.Category != "A" {
		t.Fatalf("TER 2%% %+v %v", high, e)
	}
	if _, e := PreviewPayrollTax(s.DB, emp.ID, "2026-02", 10000000, 0, 100000); e == nil {
		t.Fatal("missing January accepted")
	}
	for i := 1; i <= 11; i++ {
		month := fmt.Sprintf("2026-%02d", i)
		_, e = PostPayrollAutomatic(s.DB, emp.ID, month, month+"-25", account(t, s, "5101"), account(t, s, "1101"), account(t, s, "2101"), "", "", fmt.Sprintf("auto-pay-%d", i), 10000000, 0, 0, 100000)
		if e != nil {
			t.Fatalf("%s: %v", month, e)
		}
	}
	dec, e := PreviewPayrollTax(s.DB, emp.ID, "2026-12", 10000000, 0, 100000)
	if e != nil || dec.AnnualTax != 2715000 || dec.Tax != 515000 {
		t.Fatalf("annual %+v %v", dec, e)
	}
	if _, e = PostPayrollAutomatic(s.DB, emp.ID, "2026-12", "2026-12-25", account(t, s, "5101"), account(t, s, "1101"), account(t, s, "2101"), "", "", "auto-pay-dec", 10000000, 0, 0, 100000); e != nil {
		t.Fatal(e)
	}
	if e = SetEmployeeTaxYearProfile(s.DB, emp.ID, 2026, "TK/0", 1, 12); e == nil {
		t.Fatal("profile changed after posting")
	}
}
func TestPartialYearPayrollRefundAndYearScopedProfiles(t *testing.T) {
	s := testStore(t)
	emp, err := AddEmployee(s.DB, "Dewi")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = CreateAccount(s.DB, models.Account{Code: "1202", Name: "Piutang PPh 21", Category: "ASSET", NormalBalance: "DEBIT"}); err != nil {
		t.Fatal(err)
	}
	if err = SetEmployeeTaxYearProfile(s.DB, emp.ID, 2026, "TK/0", 7, 12); err != nil {
		t.Fatal(err)
	}
	if _, err = PreviewPayrollTax(s.DB, emp.ID, "2026-06", 10000000, 0, 0); err == nil {
		t.Fatal("payroll before the employment start month accepted")
	}
	for month := 7; month <= 10; month++ {
		period := fmt.Sprintf("2026-%02d", month)
		if _, err = PostPayrollAutomatic(s.DB, emp.ID, period, period+"-25", account(t, s, "5101"), account(t, s, "1101"), account(t, s, "2101"), "", "", fmt.Sprintf("partial-%d", month), 10000000, 0, 0, 0); err != nil {
			t.Fatalf("post %s: %v", period, err)
		}
		if month == 7 {
			// The expected departure is recorded before the final month is posted.
			if err = SetEmployeeTaxYearProfile(s.DB, emp.ID, 2026, "TK/0", 7, 11); err != nil {
				t.Fatalf("set final employment month: %v", err)
			}
		}
	}
	final, err := PreviewPayrollTax(s.DB, emp.ID, "2026-11", 10000000, 0, 0)
	if err != nil || !final.FinalPeriod || final.AnnualTax != 0 || final.Tax != -800000 {
		t.Fatalf("mid-year final refund=%+v err=%v", final, err)
	}
	if _, err = PostPayrollAutomatic(s.DB, emp.ID, "2026-11", "2026-11-25", account(t, s, "5101"), account(t, s, "1101"), "", "", account(t, s, "1101"), "bad-refund-cash", 10000000, 0, 0, 0); err == nil {
		t.Fatal("cash account accepted as tax refund receivable")
	}
	if _, err = PostPayrollAutomatic(s.DB, emp.ID, "2026-11", "2026-11-25", account(t, s, "5101"), account(t, s, "1101"), "", "", account(t, s, "1202"), "partial-final", 10000000, 0, 0, 0); err != nil {
		t.Fatal(err)
	}
	var withholding int64
	var refundAccount string
	if err = s.DB.QueryRow("SELECT withholding,refund_account_id FROM payroll_tax_adjustments WHERE payroll_id=(SELECT id FROM payroll_runs WHERE employee_id=? AND month='2026-11')", emp.ID).Scan(&withholding, &refundAccount); err != nil || withholding != -800000 || refundAccount != account(t, s, "1202") {
		t.Fatalf("refund detail=%d %s err=%v", withholding, refundAccount, err)
	}
	history, err := PayrollHistory(s.DB)
	if err != nil || len(history) != 5 || history[0].Tax != -800000 || history[0].Net != 10800000 {
		t.Fatalf("refund history=%+v err=%v", history, err)
	}
	var debit, credit int64
	if err = s.DB.QueryRow(`SELECT sum(e.debit),sum(e.credit) FROM journal_entries e JOIN payroll_runs p ON p.journal_id=e.journal_id WHERE p.employee_id=? AND p.month='2026-11'`, emp.ID).Scan(&debit, &credit); err != nil || debit != 10800000 || credit != 10800000 {
		t.Fatalf("refund journal debit=%d credit=%d err=%v", debit, credit, err)
	}
	if _, err = PreviewPayrollTax(s.DB, emp.ID, "2026-12", 10000000, 0, 0); err == nil {
		t.Fatal("payroll beyond employment end month accepted")
	}
	if err = SetEmployeeTaxYearProfile(s.DB, emp.ID, 2026, "TK/0", 7, 12); err == nil {
		t.Fatal("final period was silently moved after posting")
	}
	if err = SetEmployeeTaxYearProfile(s.DB, emp.ID, 2026, "K/0", 7, 11); err == nil {
		t.Fatal("PTKP changed after payroll posting")
	}
	if err = SetEmployeeTaxYearProfile(s.DB, emp.ID, 2027, "K/0", 1, 12); err != nil {
		t.Fatalf("new-year PTKP could not be set after last year's posting: %v", err)
	}
	profiles, err := EmployeeTaxProfiles(s.DB, 2027)
	if err != nil || profiles[emp.ID].PTKP != "K/0" {
		t.Fatalf("year-specific profile=%+v err=%v", profiles, err)
	}
	snapshot, err := SnapshotData(s.DB)
	if err != nil {
		t.Fatal(err)
	}
	restored := testStore(t)
	if err = applySnapshot(restored.DB, snapshot); err != nil {
		t.Fatal(err)
	}
	var restoredTax int64
	var restoredRefundAccount string
	if err = restored.DB.QueryRow("SELECT withholding,refund_account_id FROM payroll_tax_adjustments WHERE payroll_id=(SELECT id FROM payroll_runs WHERE employee_id=? AND month='2026-11')", emp.ID).Scan(&restoredTax, &restoredRefundAccount); err != nil || restoredTax != -800000 || restoredRefundAccount != account(t, restored, "1202") {
		t.Fatalf("restored refund=%d account=%s err=%v", restoredTax, restoredRefundAccount, err)
	}
}

func TestNewModulesSnapshotRoundTrip(t *testing.T) {
	s := testStore(t)
	emp, e := AddEmployee(s.DB, "Mira")
	if e != nil {
		t.Fatal(e)
	}
	if e = SetEmployeeTaxYearProfile(s.DB, emp.ID, 2026, "K/3", 1, 12); e != nil {
		t.Fatal(e)
	}
	prior := int64(0)
	year := 2026
	if e = SaveTaxBusiness(s.DB, TaxBusiness{TaxpayerType: "orang pribadi", PriorTurnover: &prior, FirstYear: &year, TaxYear: 2026, Eligible: true}); e != nil {
		t.Fatal(e)
	}
	if _, e = PostUMKM(s.DB, "2026-01", 600000000, "2026-01-31", account(t, s, "5101"), account(t, s, "2101"), "tax-backup-key"); e != nil {
		t.Fatal(e)
	}
	var turnoverID string
	if e = s.DB.QueryRow("SELECT id FROM umkm_turnover WHERE month='2026-01'").Scan(&turnoverID); e != nil {
		t.Fatal(e)
	}
	if _, e = SetTrashRetention(s.DB, 7); e != nil {
		t.Fatal(e)
	}
	if _, e = MoveToTrash(s.DB, "umkm_turnover", turnoverID); e != nil {
		t.Fatal(e)
	}
	// Other module data references journals/accounts and must survive with their detail rows.
	if _, e = CreateAccount(s.DB, models.Account{Code: "5500", Name: "Beban Lain", Category: "EXPENSE", NormalBalance: "DEBIT"}); e != nil {
		t.Fatal(e)
	}
	content, e := SnapshotData(s.DB)
	if e != nil {
		t.Fatal(e)
	}
	if e = applySnapshot(s.DB, content); e != nil {
		t.Fatal(e)
	}
	for table, expected := range map[string]int{"employees": 1, "employee_tax_profiles": 0, "employee_tax_year_profiles": 1, "payroll_tax_adjustments": 0, "umkm_turnover": 1, "tax_business_profile": 1, "tax_rules": 2, "journals": 1, "trash_items": 1, "trash_journal_links": 1} {
		var n int
		if e = s.DB.QueryRow("SELECT count(*) FROM " + table).Scan(&n); e != nil || n != expected {
			t.Fatalf("%s=%d %v", table, n, e)
		}
	}
	var retention int
	if e = s.DB.QueryRow("SELECT retention_days FROM trash_settings WHERE id=1").Scan(&retention); e != nil || retention != 7 {
		t.Fatalf("trash retention=%d %v", retention, e)
	}
	list, e := ListTrash(s.DB)
	if e != nil || len(list.Items) != 1 || list.RetentionDays != 7 || list.Items[0].RecordID != turnoverID {
		t.Fatalf("trash snapshot round trip=%+v err=%v", list, e)
	}
	var check string
	if e = s.DB.QueryRow("PRAGMA integrity_check").Scan(&check); e != nil || check != "ok" {
		t.Fatalf("integrity %s %v", check, e)
	}
}

func TestV25SnapshotCompatibilityInitializesTrashDefaults(t *testing.T) {
	source := testStore(t)
	content, err := SnapshotData(source.DB)
	if err != nil {
		t.Fatal(err)
	}
	var old Snapshot
	if err = json.Unmarshal(content, &old); err != nil {
		t.Fatal(err)
	}
	old.Format = previousSnapshotFormat
	delete(old.Modules, "trash_settings")
	delete(old.Modules, "trash_items")
	delete(old.Modules, "trash_journal_links")
	oldContent, err := json.Marshal(old)
	if err != nil {
		t.Fatal(err)
	}
	target := testStore(t)
	if _, err = SetTrashRetention(target.DB, 7); err != nil {
		t.Fatal(err)
	}
	journal, err := CreateJournal(target.DB, "2026-11-29", "Manual", []models.CreateEntry{{AccountID: account(t, target, "1101"), Debit: 100}, {AccountID: account(t, target, "4101"), Credit: 100}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = MoveToTrash(target.DB, "journal", journal.ID); err != nil {
		t.Fatal(err)
	}
	if err = applySnapshot(target.DB, oldContent); err != nil {
		t.Fatal(err)
	}
	settings, err := GetTrashSettings(target.DB)
	if err != nil || settings["retention_days"] != 30 {
		t.Fatalf("old snapshot trash default=%v err=%v", settings, err)
	}
	list, err := ListTrash(target.DB)
	if err != nil || list.RetentionDays != 30 || len(list.Items) != 0 {
		t.Fatalf("old snapshot trash=%+v err=%v", list, err)
	}
}

func TestV23SnapshotUpgradeRebuildsYearProfile(t *testing.T) {
	source := testStore(t)
	emp, err := AddEmployee(source.DB, "Nadia")
	if err != nil {
		t.Fatal(err)
	}
	if err = SetEmployeeTaxYearProfile(source.DB, emp.ID, 2026, "TK/0", 1, 12); err != nil {
		t.Fatal(err)
	}
	if _, err = PostPayrollAutomatic(source.DB, emp.ID, "2026-01", "2026-01-31", account(t, source, "5101"), account(t, source, "1101"), account(t, source, "2101"), "", "", "v23-compat", 10000000, 0, 0, 0); err != nil {
		t.Fatal(err)
	}
	content, err := SnapshotData(source.DB)
	if err != nil {
		t.Fatal(err)
	}
	var old Snapshot
	if err = json.Unmarshal(content, &old); err != nil {
		t.Fatal(err)
	}
	old.Format = intermediateSnapshotFormat
	old.Modules["employee_tax_profiles"] = append(old.Modules["employee_tax_profiles"], []any{emp.ID, "TK/0", int64(1)})
	delete(old.Modules, "employee_tax_year_profiles")
	delete(old.Modules, "payroll_tax_adjustments")
	delete(old.Modules, "trash_settings")
	delete(old.Modules, "trash_items")
	delete(old.Modules, "trash_journal_links")
	oldContent, err := json.Marshal(old)
	if err != nil {
		t.Fatal(err)
	}
	target := testStore(t)
	if err = applySnapshot(target.DB, oldContent); err != nil {
		t.Fatal(err)
	}
	profiles, err := EmployeeTaxProfiles(target.DB, 2026)
	if err != nil || profiles[emp.ID].PTKP != "TK/0" || profiles[emp.ID].StartMonth != 1 || profiles[emp.ID].EndMonth != 12 {
		t.Fatalf("v23 profile migration=%+v err=%v", profiles, err)
	}
	if _, err = PreviewPayrollTax(target.DB, emp.ID, "2026-02", 10000000, 0, 0); err != nil {
		t.Fatalf("restored v23 payroll cannot continue: %v", err)
	}
}

func TestV24SnapshotCompatibilityDefaultsTaxSubjectFullYear(t *testing.T) {
	source := testStore(t)
	emp, err := AddEmployee(source.DB, "Maya")
	if err != nil {
		t.Fatal(err)
	}
	if err = SetEmployeeTaxYearProfile(source.DB, emp.ID, 2026, "TK/0", 7, 11); err != nil {
		t.Fatal(err)
	}
	content, err := SnapshotData(source.DB)
	if err != nil {
		t.Fatal(err)
	}
	var old Snapshot
	if err = json.Unmarshal(content, &old); err != nil {
		t.Fatal(err)
	}
	old.Format = olderSnapshotFormat
	delete(old.Modules, "trash_settings")
	delete(old.Modules, "trash_items")
	delete(old.Modules, "trash_journal_links")
	for i, row := range old.Modules["employee_tax_year_profiles"] {
		old.Modules["employee_tax_year_profiles"][i] = row[:5]
	}
	oldContent, err := json.Marshal(old)
	if err != nil {
		t.Fatal(err)
	}
	target := testStore(t)
	if err = applySnapshot(target.DB, oldContent); err != nil {
		t.Fatal(err)
	}
	profiles, err := EmployeeTaxProfiles(target.DB, 2026)
	if err != nil || !profiles[emp.ID].TaxSubjectFullYear || profiles[emp.ID].StartMonth != 7 || profiles[emp.ID].EndMonth != 11 {
		t.Fatalf("v24 profile migration=%+v err=%v", profiles, err)
	}
}

func TestPortableV25RoundTripWithTaxAndPayrollDetails(t *testing.T) {
	source := testStore(t)
	emp, e := AddEmployee(source.DB, "Rina")
	if e != nil {
		t.Fatal(e)
	}
	if e = SetEmployeeTaxYearProfile(source.DB, emp.ID, 2026, "TK/0", 1, 12); e != nil {
		t.Fatal(e)
	}
	if _, e = PostPayrollAutomatic(source.DB, emp.ID, "2026-01", "2026-01-31", account(t, source, "5101"), account(t, source, "1101"), "", "", "", "backup-auto-pay", 5000000, 0, 0, 0); e != nil {
		t.Fatal(e)
	}
	prior := int64(0)
	registered := 2024
	if e = SaveTaxBusiness(source.DB, TaxBusiness{TaxpayerType: "orang pribadi", PriorTurnover: &prior, FirstYear: &registered, TaxYear: 2026, Eligible: true}); e != nil {
		t.Fatal(e)
	}
	if _, e = PostUMKM(source.DB, "2026-01", 650000000, "2026-01-31", account(t, source, "5101"), account(t, source, "2101"), "backup-tax"); e != nil {
		t.Fatal(e)
	}
	exported, e := PortableExportData(source.DB)
	if e != nil {
		t.Fatal(e)
	}
	target := testStore(t)
	if e = PortableImportData(target.DB, t.TempDir(), bytes.Repeat([]byte{24}, 32), exported.EncryptedData, exported.RecoveryCode); e != nil {
		t.Fatal(e)
	}
	for table, expected := range map[string]int{"employees": 1, "employee_tax_profiles": 0, "employee_tax_year_profiles": 1, "payroll_runs": 1, "payroll_tax_details": 1, "payroll_tax_adjustments": 1, "umkm_turnover": 1, "journals": 2} {
		var n int
		if e = target.DB.QueryRow("SELECT count(*) FROM " + table).Scan(&n); e != nil || n != expected {
			t.Fatalf("%s=%d %v", table, n, e)
		}
	}
	if e = PortableImportData(target.DB, t.TempDir(), bytes.Repeat([]byte{24}, 32), exported.EncryptedData, "wrong-wrong-wrong-wrong-xx"); e == nil {
		t.Fatal("accepted invalid code")
	}
}

func TestUMKMHistoricTransitionEffectiveDateAnd2027(t *testing.T) {
	s := testStore(t)
	prior := int64(0)
	registered := 2018 // Original seven-year term ended in 2024: PP 20/2026 transition covers 2026.
	if e := SaveTaxBusiness(s.DB, TaxBusiness{TaxpayerType: "orang pribadi", PriorTurnover: &prior, FirstYear: &registered, TaxYear: 2026, Eligible: true}); e != nil {
		t.Fatal(e)
	}
	for month := 1; month <= 3; month++ {
		m := fmt.Sprintf("2026-%02d", month)
		p, e := PreviewUMKM(s.DB, m, 0)
		if e != nil || p.Rule.ID != "umkm-pre2026" {
			t.Fatalf("historic transition %s: %+v %v", m, p, e)
		}
		if _, e = PostUMKM(s.DB, m, 0, m+"-28", "", "", fmt.Sprintf("transition-%d", month)); e != nil {
			t.Fatal(e)
		}
	}
	april, e := PreviewUMKM(s.DB, "2026-04", 0)
	if e != nil || april.Rule.ID != "umkm-2026" || april.Warning == "" {
		t.Fatalf("22 April rule not selected for closing monthly period: %+v %v", april, e)
	}

	// A 2027 profile uses PP 20/2026 without the former seven-year limit.
	registered = 2015
	if e = SaveTaxBusiness(s.DB, TaxBusiness{TaxpayerType: "orang pribadi", PriorTurnover: &prior, FirstYear: &registered, TaxYear: 2027, Eligible: true}); e != nil {
		t.Fatal(e)
	}
	if _, e = PreviewUMKM(s.DB, "2027-01", 500000000); e != nil {
		t.Fatal(e)
	}
	if _, e = PreviewUMKM(s.DB, "2026-05", 0); e == nil {
		t.Fatal("cross-year profile mismatch accepted")
	}
}

func TestTEROfficialBoundaryEdges(t *testing.T) {
	if len(terTables["A"]) != 44 || len(terTables["B"]) != 40 || len(terTables["C"]) != 41 {
		t.Fatalf("unexpected official table sizes: A=%d B=%d C=%d", len(terTables["A"]), len(terTables["B"]), len(terTables["C"]))
	}
	s := testStore(t)
	cases := []struct {
		ptkp      string
		threshold int64
		aboveTax  int64
	}{{"TK/0", 5400000, 13500}, {"TK/2", 6200000, 15500}, {"K/3", 6600000, 16500}}
	for i, tc := range cases {
		emp, e := AddEmployee(s.DB, fmt.Sprintf("Boundary %d", i))
		if e != nil {
			t.Fatal(e)
		}
		if e = SetEmployeeTaxYearProfile(s.DB, emp.ID, 2026, tc.ptkp, 1, 12); e != nil {
			t.Fatal(e)
		}
		at, e := PreviewPayrollTax(s.DB, emp.ID, "2026-01", tc.threshold, 0, 0)
		if e != nil || at.Tax != 0 {
			t.Fatalf("%s inclusive zero boundary: %+v %v", tc.ptkp, at, e)
		}
		above, e := PreviewPayrollTax(s.DB, emp.ID, "2026-01", tc.threshold+1, 0, 0)
		if e != nil || above.Tax != tc.aboveTax || above.RateBPS != 25 {
			t.Fatalf("%s first taxable rupiah: %+v %v", tc.ptkp, above, e)
		}
	}
}

func TestTaxPostingRollsBackJournalWhenDetailInsertFails(t *testing.T) {
	s := testStore(t)
	prior := int64(0)
	registered := 2024
	if e := SaveTaxBusiness(s.DB, TaxBusiness{TaxpayerType: "orang pribadi", PriorTurnover: &prior, FirstYear: &registered, TaxYear: 2026, Eligible: true}); e != nil {
		t.Fatal(e)
	}
	if _, e := s.DB.Exec(`CREATE TRIGGER reject_umkm BEFORE INSERT ON umkm_turnover BEGIN SELECT RAISE(ABORT,'forced detail failure'); END;`); e != nil {
		t.Fatal(e)
	}
	if _, e := PostUMKM(s.DB, "2026-01", 600000000, "2026-01-31", account(t, s, "5101"), account(t, s, "2101"), "rollback-umkm"); e == nil {
		t.Fatal("forced UMKM detail failure accepted")
	}
	var journals, rows int
	if e := s.DB.QueryRow("SELECT count(*) FROM journals").Scan(&journals); e != nil {
		t.Fatal(e)
	}
	if e := s.DB.QueryRow("SELECT count(*) FROM umkm_turnover").Scan(&rows); e != nil {
		t.Fatal(e)
	}
	if journals != 0 || rows != 0 {
		t.Fatalf("partial UMKM post remained: journals=%d rows=%d", journals, rows)
	}
	if _, e := s.DB.Exec("DROP TRIGGER reject_umkm"); e != nil {
		t.Fatal(e)
	}

	emp, e := AddEmployee(s.DB, "Rollback Payroll")
	if e != nil {
		t.Fatal(e)
	}
	if e = SetEmployeeTaxYearProfile(s.DB, emp.ID, 2026, "TK/0", 1, 12); e != nil {
		t.Fatal(e)
	}
	if _, e = s.DB.Exec(`CREATE TRIGGER reject_tax_detail BEFORE INSERT ON payroll_tax_details BEGIN SELECT RAISE(ABORT,'forced detail failure'); END;`); e != nil {
		t.Fatal(e)
	}
	if _, e = PostPayrollAutomatic(s.DB, emp.ID, "2026-01", "2026-01-31", account(t, s, "5101"), account(t, s, "1101"), account(t, s, "2101"), "", "", "rollback-payroll", 10000000, 0, 0, 0); e == nil {
		t.Fatal("forced payroll detail failure accepted")
	}
	var payroll int
	if e = s.DB.QueryRow("SELECT count(*) FROM journals").Scan(&journals); e != nil {
		t.Fatal(e)
	}
	if e = s.DB.QueryRow("SELECT count(*) FROM payroll_runs").Scan(&payroll); e != nil {
		t.Fatal(e)
	}
	if journals != 0 || payroll != 0 {
		t.Fatalf("partial payroll post remained: journals=%d payroll=%d", journals, payroll)
	}
}

func TestPartialTaxSubjectStatusRequiresManualPayroll(t *testing.T) {
	s := testStore(t)
	emp, err := AddEmployee(s.DB, "Rafi")
	if err != nil {
		t.Fatal(err)
	}
	if err = SetEmployeeTaxYearProfile(s.DB, emp.ID, 2026, "TK/0", 9, 12, false); err != nil {
		t.Fatalf("partial-year tax-subject profile could not be saved for manual payroll: %v", err)
	}
	profiles, err := EmployeeTaxProfiles(s.DB, 2026)
	if err != nil || profiles[emp.ID].TaxSubjectFullYear {
		t.Fatalf("partial-year tax status=%+v err=%v", profiles[emp.ID], err)
	}
	if _, err = PreviewPayrollTax(s.DB, emp.ID, "2026-09", 10000000, 0, 0); err == nil {
		t.Fatal("automatic withholding accepted a partial-year tax-subject status")
	}
	if _, err = PostPayroll(s.DB, emp.ID, "2026-09", "2026-09-30", account(t, s, "5101"), account(t, s, "1101"), account(t, s, "2101"), "", "partial-subject-manual", 10000000, 0, 0, 100000); err != nil {
		t.Fatalf("manual payroll was blocked for partial-year tax-subject status: %v", err)
	}
	if err = SetEmployeeTaxYearProfile(s.DB, emp.ID, 2026, "TK/0", 9, 12, true); err == nil {
		t.Fatal("tax-subject status changed after payroll posting")
	}
}

func TestV13TaxSubjectMigration(t *testing.T) {
	s := testStore(t)
	emp, err := AddEmployee(s.DB, "Dina")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.DB.Exec(`DROP TABLE trash_journal_links;
DROP TABLE trash_items;
DROP TABLE trash_settings;
DROP TABLE employee_tax_year_profiles;
CREATE TABLE employee_tax_year_profiles(employee_id TEXT NOT NULL REFERENCES employees(id),tax_year INTEGER NOT NULL,ptkp TEXT NOT NULL,start_month INTEGER NOT NULL,end_month INTEGER NOT NULL,PRIMARY KEY(employee_id,tax_year));
INSERT INTO employee_tax_year_profiles(employee_id,tax_year,ptkp,start_month,end_month) VALUES(?,2026,'TK/0',1,12);
PRAGMA user_version=13;`, emp.ID); err != nil {
		t.Fatal(err)
	}
	if err = s.Migrate(); err != nil {
		t.Fatalf("migrate schema v13 to v15: %v", err)
	}
	var fullYear, version int
	if err = s.DB.QueryRow("SELECT tax_subject_full_year FROM employee_tax_year_profiles WHERE employee_id=? AND tax_year=2026", emp.ID).Scan(&fullYear); err != nil || fullYear != 1 {
		t.Fatalf("legacy tax-subject default=%d err=%v", fullYear, err)
	}
	if err = s.DB.QueryRow("PRAGMA user_version").Scan(&version); err != nil || version != 16 {
		t.Fatalf("schema version=%d err=%v", version, err)
	}
}

func TestV11ToV15TaxAndTrashMigrationPreservesExistingJournal(t *testing.T) {
	dir := t.TempDir()
	key := bytes.Repeat([]byte{31}, 32)
	s, e := db.New(dir, key)
	if e != nil {
		t.Fatal(e)
	}
	j, e := CreateJournal(s.DB, "2026-01-01", "before tax migration", []models.CreateEntry{{AccountID: account(t, s, "1101"), Debit: 12345}, {AccountID: account(t, s, "3101"), Credit: 12345}})
	if e != nil {
		t.Fatal(e)
	}
	if _, e = s.DB.Exec(`DROP TABLE trash_journal_links; DROP TABLE trash_items; DROP TABLE trash_settings; DROP TABLE payroll_tax_details; DROP TABLE employee_tax_year_profiles; DROP TABLE payroll_tax_adjustments; DROP TABLE employee_tax_profiles; DROP TABLE umkm_turnover; DROP TABLE tax_business_profile; DROP TABLE tax_rules; PRAGMA user_version=11;`); e != nil {
		t.Fatal(e)
	}
	if e = s.Persist(); e != nil {
		t.Fatal(e)
	}
	if e = s.Close(); e != nil {
		t.Fatal(e)
	}
	reopened, e := db.New(dir, key)
	if e != nil {
		t.Fatal(e)
	}
	defer reopened.Close()
	var entries, version, rules, retention int
	if e = reopened.DB.QueryRow("SELECT count(*) FROM journal_entries WHERE journal_id=?", j.ID).Scan(&entries); e != nil {
		t.Fatal(e)
	}
	if e = reopened.DB.QueryRow("PRAGMA user_version").Scan(&version); e != nil {
		t.Fatal(e)
	}
	if e = reopened.DB.QueryRow("SELECT count(*) FROM tax_rules").Scan(&rules); e != nil {
		t.Fatal(e)
	}
	if e = reopened.DB.QueryRow("SELECT retention_days FROM trash_settings WHERE id=1").Scan(&retention); e != nil {
		t.Fatal(e)
	}
	if entries != 2 || version != 16 || rules != 2 || retention != 30 {
		t.Fatalf("migration state entries=%d version=%d rules=%d retention=%d", entries, version, rules, retention)
	}
}

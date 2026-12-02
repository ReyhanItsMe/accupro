package services

import (
	"accupro/backend/internal/models"
	"database/sql"
	"errors"
	"fmt"
	"github.com/google/uuid"
	"math"
	"strconv"
	"strings"
	"time"
)

const terSource = "PP 58/2023 Lampiran; PMK 168/2023; DJP Buku PPh 21/26 tabel 6.2-6.4"

type TaxCalculation struct {
	Tax         int64  `json:"tax"`
	Gross       int64  `json:"gross"`
	Category    string `json:"category"`
	RateBPS     int64  `json:"rate_bps"`
	AnnualTax   int64  `json:"annual_tax"`
	Pension     int64  `json:"pension"`
	FinalPeriod bool   `json:"final_period"`
	StartMonth  int    `json:"start_month"`
	EndMonth    int    `json:"end_month"`
	Source      string `json:"source"`
}

type PayrollTaxYearProfile struct {
	EmployeeID          string `json:"employee_id"`
	PTKP                string `json:"ptkp"`
	StartMonth          int    `json:"start_month"`
	EndMonth            int    `json:"end_month"`
	TaxSubjectFullYear  bool   `json:"tax_subject_full_year"`
}

func taxCategory(ptkp string) (string, int64, error) {
	switch ptkp {
	case "TK/0":
		return "A", 54000000, nil
	case "TK/1":
		return "A", 58500000, nil
	case "TK/2":
		return "B", 63000000, nil
	case "TK/3":
		return "B", 67500000, nil
	case "K/0":
		return "A", 58500000, nil
	case "K/1":
		return "B", 63000000, nil
	case "K/2":
		return "B", 67500000, nil
	case "K/3":
		return "C", 72000000, nil
	default:
		return "", 0, errors.New("Status PTKP tidak didukung (TK/0–TK/3 atau K/0–K/3)")
	}
}
func SetEmployeeTaxYearProfile(c *sql.DB, employeeID string, taxYear int, ptkp string, startMonth, endMonth int, taxSubjectFullYear ...bool) error {
	if !fiscalYearKey(taxYear) || startMonth < 1 || startMonth > 12 || endMonth < startMonth || endMonth > 12 {
		return errors.New("Tahun dan periode kerja PPh 21 tidak valid")
	}
	fullYear := true
	if len(taxSubjectFullYear) > 1 {
		return errors.New("Status kewajiban pajak subjektif tidak valid")
	}
	if len(taxSubjectFullYear) == 1 {
		fullYear = taxSubjectFullYear[0]
	}
	if _, _, e := taxCategory(ptkp); e != nil {
		return e
	}
	tx, err := c.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var exists int
	if e := tx.QueryRow(`SELECT 1 FROM employees e WHERE e.id=? AND e.is_active=1 AND NOT EXISTS
(SELECT 1 FROM trash_items t WHERE t.record_type='employee' AND t.record_id=e.id)`, employeeID).Scan(&exists); e != nil {
		return errors.New("Karyawan tidak aktif/tidak ditemukan")
	}
	profile := PayrollTaxYearProfile{EmployeeID: employeeID, PTKP: ptkp, StartMonth: startMonth, EndMonth: endMonth, TaxSubjectFullYear: fullYear}
	var current PayrollTaxYearProfile
	err = tx.QueryRow("SELECT employee_id,ptkp,start_month,end_month,tax_subject_full_year FROM employee_tax_year_profiles WHERE employee_id=? AND tax_year=?", employeeID, taxYear).Scan(&current.EmployeeID, &current.PTKP, &current.StartMonth, &current.EndMonth, &current.TaxSubjectFullYear)
	hasCurrent := err == nil
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	var payrollCount int
	if err = tx.QueryRow("SELECT count(*) FROM payroll_runs WHERE employee_id=? AND month>=? AND month<=?", employeeID, fmt.Sprintf("%04d-01", taxYear), fmt.Sprintf("%04d-12", taxYear)).Scan(&payrollCount); err != nil {
		return err
	}
	if payrollCount > 0 {
		if !hasCurrent || current.PTKP != ptkp || current.StartMonth != startMonth || current.TaxSubjectFullYear != fullYear {
			return errors.New("PTKP, bulan mulai, dan cakupan kewajiban pajak subjektif dikunci setelah payroll tahun ini diposting; gunakan koreksi manual yang ditinjau ahli pajak")
		}
		if current.EndMonth != endMonth {
			var lastMonth int
			if err = tx.QueryRow("SELECT COALESCE(MAX(CAST(substr(month,6,2) AS INTEGER)),0) FROM payroll_runs WHERE employee_id=? AND month>=? AND month<=?", employeeID, fmt.Sprintf("%04d-01", taxYear), fmt.Sprintf("%04d-12", taxYear)).Scan(&lastMonth); err != nil {
				return err
			}
			if current.EndMonth <= lastMonth {
				return errors.New("Periode terakhir sudah diposting; perubahan bulan akhir perlu koreksi manual yang ditinjau ahli pajak")
			}
			if endMonth <= lastMonth {
				return errors.New("Bulan akhir kerja harus sesudah bulan payroll terakhir agar periode terakhir dapat direkonsiliasi dengan benar")
			}
		}
	}
	if _, err = tx.Exec(`INSERT INTO employee_tax_year_profiles(employee_id,tax_year,ptkp,start_month,end_month,tax_subject_full_year) VALUES(?,?,?,?,?,?)
ON CONFLICT(employee_id,tax_year) DO UPDATE SET ptkp=excluded.ptkp,start_month=excluded.start_month,end_month=excluded.end_month,tax_subject_full_year=excluded.tax_subject_full_year`, profile.EmployeeID, taxYear, profile.PTKP, profile.StartMonth, profile.EndMonth, profile.TaxSubjectFullYear); err != nil {
		return err
	}
	return tx.Commit()
}

func EmployeeTaxProfiles(c *sql.DB, taxYear int) (map[string]PayrollTaxYearProfile, error) {
	if !fiscalYearKey(taxYear) {
		return nil, errors.New("Tahun pajak PPh 21 tidak valid")
	}
	rows, e := c.Query(`SELECT p.employee_id,p.ptkp,p.start_month,p.end_month,p.tax_subject_full_year
FROM employee_tax_year_profiles p WHERE p.tax_year=?
AND NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='employee' AND t.record_id=p.employee_id)
ORDER BY p.employee_id`, taxYear)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	out := map[string]PayrollTaxYearProfile{}
	for rows.Next() {
		var profile PayrollTaxYearProfile
		if e = rows.Scan(&profile.EmployeeID, &profile.PTKP, &profile.StartMonth, &profile.EndMonth, &profile.TaxSubjectFullYear); e != nil {
			return nil, e
		}
		out[profile.EmployeeID] = profile
	}
	return out, rows.Err()
}
func annualArticle17(pkp int64) int64 {
	var total int64
	for _, b := range []struct{ width, rate int64 }{{60000000, 5}, {190000000, 15}, {250000000, 25}, {4500000000, 30}, {math.MaxInt64, 35}} {
		taxable := pkp
		if taxable > b.width {
			taxable = b.width
		}
		if taxable > 0 {
			total += taxable * b.rate / 100
		}
		pkp -= taxable
	}
	return total
}

// Preview PPh 21 for a permanent employee whose tax-subject status covers the
// full calendar year. Employment may start after January or end before December.
// Preview and posting are recomputed by the backend before a journal is written.
func PreviewPayrollTax(c fiscalQueryer, employeeID, month string, base, allowance, pension int64) (TaxCalculation, error) {
	if e := budgetMonth(month); e != nil {
		return TaxCalculation{}, e
	}
	if base < 0 || allowance < 0 || pension < 0 || base > safe-allowance || pension > safe {
		return TaxCalculation{}, errors.New("Nominal PPh 21 tidak valid")
	}
	gross := base + allowance
	if gross > 1000000000000 {
		return TaxCalculation{}, errors.New("Gaji di luar rentang yang didukung")
	}
	taxYear, err := strconv.Atoi(month[:4])
	if err != nil || !fiscalYearKey(taxYear) {
		return TaxCalculation{}, errors.New("Tahun pajak PPh 21 tidak valid")
	}
	monthNumber := int(month[5]-'0')*10 + int(month[6]-'0')
	var ptkp string
	var startMonth, endMonth int
	var taxSubjectFullYear bool
	if e := c.QueryRow(`SELECT p.ptkp,p.start_month,p.end_month,p.tax_subject_full_year FROM employee_tax_year_profiles p
JOIN employees e ON e.id=p.employee_id WHERE p.employee_id=? AND p.tax_year=? AND e.is_active=1
AND NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='employee' AND t.record_id=e.id)`, employeeID, taxYear).Scan(&ptkp, &startMonth, &endMonth, &taxSubjectFullYear); e != nil {
		return TaxCalculation{}, errors.New("Atur PTKP dan periode kerja pada tahun pajak ini sebelum menghitung otomatis")
	}
	if !taxSubjectFullYear {
		return TaxCalculation{}, errors.New("Otomatisasi hanya mendukung pegawai dengan kewajiban pajak subjektif satu tahun kalender; gunakan pemotongan manual dan tinjau dengan ahli pajak")
	}
	if monthNumber < startMonth || monthNumber > endMonth {
		return TaxCalculation{}, fmt.Errorf("Periode %s berada di luar masa kerja yang disimpan (%02d–%02d)", month, startMonth, endMonth)
	}
	cat, nonTaxable, e := taxCategory(ptkp)
	if e != nil {
		return TaxCalculation{}, e
	}
	var exists int
	if e = c.QueryRow("SELECT count(*) FROM payroll_runs WHERE employee_id=? AND month=?", employeeID, month).Scan(&exists); e != nil {
		return TaxCalculation{}, e
	}
	if exists != 0 {
		return TaxCalculation{}, errors.New("Gaji bulan ini sudah diposting")
	}
	yearStart := fmt.Sprintf("%04d-%02d", taxYear, startMonth)
	var months int
	var priorGross, priorPension, priorTax int64
	// Manual withholding cannot be used as the source of an automatic final reconciliation.
	e = c.QueryRow(`SELECT count(*),COALESCE(sum(p.base_salary+p.allowance),0),COALESCE(sum(d.pension),0),
COALESCE(sum(COALESCE(a.withholding,p.pph21_manual)),0)
FROM payroll_runs p JOIN payroll_tax_details d ON d.payroll_id=p.id
LEFT JOIN payroll_tax_adjustments a ON a.payroll_id=p.id
WHERE p.employee_id=? AND p.month>=? AND p.month<?
AND NOT EXISTS (SELECT 1 FROM trash_journal_links x WHERE x.journal_id=p.journal_id)`, employeeID, yearStart, month).Scan(&months, &priorGross, &priorPension, &priorTax)
	if e != nil {
		return TaxCalculation{}, e
	}
	expected := monthNumber - startMonth
	if months != expected {
		return TaxCalculation{}, errors.New("Posting PPh 21 otomatis harus berurutan sejak bulan mulai kerja; bulan kosong atau gaji manual perlu direkonsiliasi manual")
	}
	result := TaxCalculation{Gross: gross, Category: cat, Pension: pension, StartMonth: startMonth, EndMonth: endMonth, Source: terSource}
	if monthNumber != endMonth {
		for _, bracket := range terTables[cat] {
			if gross <= bracket.max {
				result.RateBPS = bracket.bps
				result.Tax = gross * bracket.bps / 10000
				break
			}
		}
		return result, nil
	}
	// The final period is the last month at this employer, including a mid-year
	// departure. Position expense is 5%, capped at Rp500,000 per working month
	// (and Rp6,000,000 for a full year); qualifying employee pension is deductible.
	annualGross := priorGross + gross
	jobCost := annualGross * 5 / 100
	jobCap := int64(endMonth-startMonth+1) * 500000
	if jobCap > 6000000 {
		jobCap = 6000000
	}
	if jobCost > jobCap {
		jobCost = jobCap
	}
	taxable := annualGross - jobCost - priorPension - pension - nonTaxable
	if taxable < 0 {
		taxable = 0
	}
	taxable = taxable / 1000 * 1000
	result.AnnualTax = annualArticle17(taxable)
	result.Tax = result.AnnualTax - priorTax
	result.FinalPeriod = true
	result.Source += " · rekonsiliasi masa pajak terakhir (Pasal 17)"
	// A negative final-period amount is an overwithholding refund owed to the
	// employee. The caller posts it only when an asset account is supplied.
	return result, nil
}
func PostPayrollAutomatic(c *sql.DB, employeeID, month, date, expenseID, cashID, taxID, deductionID, refundAccountID, key string, base, allowance, deduction, pension int64) (any, error) {
	calculation, e := PreviewPayrollTax(c, employeeID, month, base, allowance, pension)
	if e != nil {
		return nil, e
	}
	if !strings.HasPrefix(date, month) {
		return nil, errors.New("Tanggal pembayaran harus pada bulan yang diposting")
	}
	return postPayroll(c, employeeID, month, date, expenseID, cashID, taxID, deductionID, refundAccountID, key, base, allowance, deduction, calculation.Tax, &calculation)
}

type UMKMRule struct {
	ID            string `json:"id"`
	RateBPS       int64  `json:"rate_bps"`
	Exempt        int64  `json:"exempt_amount"`
	Limit         int64  `json:"turnover_limit"`
	FacilityYears int    `json:"facility_years"`
	BerlakuMulai  string `json:"berlaku_mulai"`
	Sumber        string `json:"sumber"`
}
type TaxBusiness struct {
	TaxpayerType  string `json:"taxpayer_type"`
	PriorTurnover *int64 `json:"prior_year_turnover"`
	Eligible      bool   `json:"eligible"`
	FirstYear     *int   `json:"first_registered_year"`
	TaxYear       int    `json:"tax_year"`
}
type UMKMPreview struct {
	Month      string   `json:"month"`
	Turnover   int64    `json:"turnover"`
	Previous   int64    `json:"previous"`
	Cumulative int64    `json:"cumulative"`
	Taxable    int64    `json:"taxable"`
	Tax        int64    `json:"tax"`
	Warning    string   `json:"warning"`
	Rule       UMKMRule `json:"rule"`
}

func UMKMSettings(c *sql.DB) (any, error) {
	rows, e := c.Query("SELECT id,rate_bps,exempt_amount,turnover_limit,facility_years,berlaku_mulai,sumber FROM tax_rules ORDER BY berlaku_mulai")
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	rules := []UMKMRule{}
	for rows.Next() {
		var r UMKMRule
		if e = rows.Scan(&r.ID, &r.RateBPS, &r.Exempt, &r.Limit, &r.FacilityYears, &r.BerlakuMulai, &r.Sumber); e != nil {
			return nil, e
		}
		rules = append(rules, r)
	}
	if e = rows.Err(); e != nil {
		return nil, e
	}
	var typ string
	var turnover sql.NullInt64
	var year sql.NullInt64
	var taxYear sql.NullInt64
	var eligible int
	if e = c.QueryRow("SELECT taxpayer_type,prior_year_turnover,eligible,first_registered_year,tax_year FROM tax_business_profile WHERE id=1").Scan(&typ, &turnover, &eligible, &year, &taxYear); e != nil {
		return nil, e
	}
	b := TaxBusiness{TaxpayerType: typ, Eligible: eligible == 1}
	if taxYear.Valid {
		b.TaxYear = int(taxYear.Int64)
	}
	if turnover.Valid {
		b.PriorTurnover = &turnover.Int64
	}
	if year.Valid {
		y := int(year.Int64)
		b.FirstYear = &y
	}
	return map[string]any{"rules": rules, "business": b}, nil
}
func SaveTaxBusiness(c *sql.DB, b TaxBusiness) error {
	if b.TaxpayerType != "orang pribadi" {
		return errors.New("Saat ini PPh final UMKM hanya mendukung wajib pajak orang pribadi")
	}
	if b.PriorTurnover != nil && (*b.PriorTurnover < 0 || *b.PriorTurnover > safe) {
		return errors.New("Omzet tahun sebelumnya tidak valid")
	}
	if b.TaxYear < 2022 || b.TaxYear > time.Now().Year()+1 {
		return errors.New("Tahun pajak tidak valid")
	}
	if b.FirstYear != nil && (*b.FirstYear < 1900 || *b.FirstYear > time.Now().Year()) {
		return errors.New("Tahun terdaftar tidak valid")
	}
	var count int
	if e := c.QueryRow("SELECT count(*) FROM umkm_turnover WHERE month>=? AND month<?", fmt.Sprintf("%04d-01", b.TaxYear), fmt.Sprintf("%04d-01", b.TaxYear+1)).Scan(&count); e != nil {
		return e
	}
	if count > 0 {
		return errors.New("Pengaturan kelayakan dikunci setelah omzet diposting; konsultasikan koreksi pajak")
	}
	_, e := c.Exec("UPDATE tax_business_profile SET taxpayer_type=?,prior_year_turnover=?,eligible=?,first_registered_year=?,tax_year=? WHERE id=1", b.TaxpayerType, b.PriorTurnover, b.Eligible, b.FirstYear, b.TaxYear)
	return e
}
func PreviewUMKM(c *sql.DB, month string, turnover int64) (UMKMPreview, error) {
	if e := budgetMonth(month); e != nil {
		return UMKMPreview{}, e
	}
	if turnover < 0 || turnover > 1000000000000 {
		return UMKMPreview{}, errors.New("Omzet tidak valid")
	}
	var typ string
	var prior sql.NullInt64
	var year sql.NullInt64
	var taxYear sql.NullInt64
	var eligible int
	if e := c.QueryRow("SELECT taxpayer_type,prior_year_turnover,eligible,first_registered_year,tax_year FROM tax_business_profile WHERE id=1").Scan(&typ, &prior, &eligible, &year, &taxYear); e != nil {
		return UMKMPreview{}, e
	}
	if !taxYear.Valid || taxYear.Int64 != int64(monthYear(month)) {
		return UMKMPreview{}, errors.New("Atur kelayakan dan omzet tahun sebelumnya untuk tahun pajak ini dahulu")
	}
	if typ != "orang pribadi" || eligible != 1 || !prior.Valid || prior.Int64 > 4800000000 {
		return UMKMPreview{}, errors.New("Verifikasi jenis WP, omzet gabungan tahun sebelumnya, dan kelayakan fasilitas pada pengaturan pajak")
	}
	var r UMKMRule
	end := month + "-31"
	if e := c.QueryRow("SELECT id,rate_bps,exempt_amount,turnover_limit,facility_years,berlaku_mulai,sumber FROM tax_rules WHERE berlaku_mulai<=? ORDER BY berlaku_mulai DESC LIMIT 1", end).Scan(&r.ID, &r.RateBPS, &r.Exempt, &r.Limit, &r.FacilityYears, &r.BerlakuMulai, &r.Sumber); e != nil {
		return UMKMPreview{}, e
	}
	if r.FacilityYears > 0 {
		if !year.Valid {
			return UMKMPreview{}, errors.New("Isi tahun terdaftar untuk memeriksa batas fasilitas historis")
		}
		first := int(year.Int64)
		taxYear := monthYear(month)
		withinOriginalTerm := taxYear-first < r.FacilityYears
		// PP 20/2026 Pasal II validates the 2026 tax year for individuals whose
		// former seven-year term ended in tax year 2024 or 2025.
		transition2026 := taxYear == 2026 && (first+r.FacilityYears-1 == 2024 || first+r.FacilityYears-1 == 2025)
		if !withinOriginalTerm && !transition2026 {
			return UMKMPreview{}, errors.New("Fasilitas 7 tahun historis/peralihan 2026 tidak berlaku; periksa tahun pendaftaran")
		}
	}
	var previous int64
	var count int
	var later int
	if e := c.QueryRow(`SELECT COALESCE(sum(u.turnover),0),count(*) FROM umkm_turnover u WHERE u.month>=? AND u.month<?
AND NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='umkm_turnover' AND t.record_id=u.id)`, month[:4]+"-01", month).Scan(&previous, &count); e != nil {
		return UMKMPreview{}, e
	}
	if e := c.QueryRow("SELECT count(*) FROM umkm_turnover WHERE month>=?", month).Scan(&later); e != nil {
		return UMKMPreview{}, e
	}
	if later != 0 {
		return UMKMPreview{}, errors.New("Periode sudah diposting atau ada periode berikutnya; posting omzet harus berurutan")
	}
	expected := int(month[5]-'0')*10 + int(month[6]-'0') - 1
	if count != expected {
		return UMKMPreview{}, errors.New("Isi omzet Januari sampai bulan sebelumnya (boleh Rp0) agar penghitungan kumulatif lengkap")
	}
	if turnover > safe-previous {
		return UMKMPreview{}, errors.New("Kumulatif omzet melampaui batas integer aman")
	}
	total := previous + turnover
	above := func(v int64) int64 {
		if v > r.Exempt {
			return v - r.Exempt
		}
		return 0
	}
	taxable := above(total) - above(previous)
	result := UMKMPreview{Month: month, Turnover: turnover, Previous: previous, Cumulative: total, Taxable: taxable, Tax: taxable * r.RateBPS / 10000, Rule: r}
	if total > r.Limit {
		result.Warning = "Omzet melampaui Rp4,8 miliar: kemungkinan tidak memenuhi syarat tahun pajak berikutnya; cek omzet gabungan pasangan/PT perorangan dan ketentuan peralihan."
	} else if total >= r.Limit*9/10 {
		result.Warning = "Omzet mendekati Rp4,8 miliar. Verifikasi seluruh omzet gabungan untuk kelayakan tahun pajak berikutnya."
	}
	if month == "2026-04" {
		transition := "Masa April 2026 memakai PP 20/2026 karena masa pajak bulanan berakhir setelah tanggal berlaku 22 April; verifikasi perlakuan masa peralihan dengan konsultan pajak."
		if result.Warning == "" {
			result.Warning = transition
		} else {
			result.Warning += " " + transition
		}
	}
	return result, nil
}
func monthYear(s string) int { var v int; fmt.Sscanf(s[:4], "%d", &v); return v }
func PostUMKM(c *sql.DB, month string, turnover int64, date, expenseID, liabilityID, key string) (any, error) {
	if !validKey(key) || !validDate(date) || !strings.HasPrefix(date, month) {
		return nil, errors.New("Tanggal/kunci posting pajak tidak valid")
	}
	p, e := PreviewUMKM(c, month, turnover)
	if e != nil {
		return nil, e
	}
	if p.Tax > 0 {
		if e = accountCategory(c, expenseID, "EXPENSE"); e != nil {
			return nil, e
		}
		if e = accountCategory(c, liabilityID, "LIABILITY"); e != nil {
			return nil, e
		}
	}
	id := uuid.NewString()
	if p.Tax == 0 {
		_, e = c.Exec("INSERT INTO umkm_turnover(id,month,turnover,taxable,tax,posting_key,rule_id) VALUES(?,?,?,?,?,?,?)", id, month, turnover, p.Taxable, 0, "umkm:"+key, p.Rule.ID)
		if e != nil {
			return nil, e
		}
		return p, nil
	}
	lines := []models.CreateEntry{{AccountID: expenseID, Debit: p.Tax}, {AccountID: liabilityID, Credit: p.Tax}}
	j, e := createJournalTagged(c, date, "Akrual PPh final UMKM "+month, lines, "", "", func(tx *sql.Tx, j models.Journal) error {
		_, err := tx.Exec("INSERT INTO umkm_turnover(id,month,turnover,taxable,tax,journal_id,posting_key,rule_id) VALUES(?,?,?,?,?,?,?,?)", id, month, turnover, p.Taxable, p.Tax, j.ID, "umkm:"+key, p.Rule.ID)
		return err
	})
	if e != nil {
		return nil, e
	}
	return map[string]any{"preview": p, "journal_id": j.ID}, nil
}
func UMKMHistory(c *sql.DB) (any, error) {
	rows, e := c.Query(`SELECT u.id,u.month,u.turnover,u.taxable,u.tax,COALESCE(u.journal_id,'') FROM umkm_turnover u
WHERE NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='umkm_turnover' AND t.record_id=u.id)
ORDER BY u.month DESC LIMIT 10000`)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, m, j string
		var gross, taxable, tax int64
		if e = rows.Scan(&id, &m, &gross, &taxable, &tax, &j); e != nil {
			return nil, e
		}
		out = append(out, map[string]any{"id": id, "month": m, "turnover": gross, "taxable": taxable, "tax": tax, "journal_id": j})
	}
	return out, rows.Err()
}

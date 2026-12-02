package services

import (
	"accupro/backend/internal/models"
	"database/sql"
	"errors"
	"github.com/google/uuid"
	"strings"
)

type Employee struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Active bool   `json:"is_active"`
}
type PayrollRun struct {
	ID         string `json:"id"`
	EmployeeID string `json:"employee_id"`
	Name       string `json:"name"`
	Month      string `json:"month"`
	PaidDate   string `json:"paid_date"`
	Base       int64  `json:"base_salary"`
	Allowance  int64  `json:"allowance"`
	Deduction  int64  `json:"other_deduction"`
	Tax        int64  `json:"pph21_manual"`
	Net        int64  `json:"net_pay"`
	JournalID  string `json:"journal_id"`
}

func AddEmployee(c *sql.DB, name string) (Employee, error) {
	e := Employee{Name: strings.TrimSpace(name), Active: true, ID: uuid.NewString()}
	if len([]rune(e.Name)) < 1 || len([]rune(e.Name)) > 120 {
		return Employee{}, errors.New("Nama karyawan tidak valid")
	}
	_, err := c.Exec("INSERT INTO employees(id,name) VALUES(?,?)", e.ID, e.Name)
	return e, err
}
func Employees(c *sql.DB) ([]Employee, error) {
	rows, e := c.Query(`SELECT e.id,e.name,e.is_active FROM employees e
WHERE NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='employee' AND t.record_id=e.id) ORDER BY e.name,e.id`)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	out := []Employee{}
	for rows.Next() {
		var r Employee
		var active int
		if e = rows.Scan(&r.ID, &r.Name, &active); e != nil {
			return nil, e
		}
		r.Active = active == 1
		out = append(out, r)
	}
	return out, rows.Err()
}
func accountCategory(c *sql.DB, id, category string) error {
	var cat string
	var active int
	if e := c.QueryRow("SELECT category,is_active FROM accounts WHERE id=?", id).Scan(&cat, &active); e != nil || cat != category || active != 1 {
		return errors.New("Akun gaji/kewajiban tidak valid atau tidak aktif")
	}
	return nil
}
func PostPayroll(c *sql.DB, employeeID, month, date, expenseID, cashID, taxID, deductionID, key string, base, allowance, deduction, tax int64) (any, error) {
	return postPayroll(c, employeeID, month, date, expenseID, cashID, taxID, deductionID, "", key, base, allowance, deduction, tax, nil)
}
func postPayroll(c *sql.DB, employeeID, month, date, expenseID, cashID, taxID, deductionID, refundAccountID, key string, base, allowance, deduction, tax int64, calculation *TaxCalculation) (any, error) {
	if e := budgetMonth(month); e != nil {
		return nil, e
	}
	if !validDate(date) || date[:7] < month || !validKey(key) || base < 0 || allowance < 0 || deduction < 0 || tax < -safe || tax > safe || base > safe-allowance {
		return nil, errors.New("Tanggal/nominal/kunci payroll tidak valid")
	}
	if calculation == nil && tax < 0 {
		return nil, errors.New("Pengembalian PPh 21 hanya dapat diposting dari rekonsiliasi otomatis")
	}
	gross := base + allowance
	if gross > safe || deduction > gross || tax > gross-deduction {
		return nil, errors.New("Gaji bersih tidak valid")
	}
	net := gross - deduction - tax
	if net <= 0 || net > safe {
		return nil, errors.New("Gaji bersih tidak valid")
	}
	var name string
	var active int
	if e := c.QueryRow(`SELECT name,is_active FROM employees e WHERE id=? AND NOT EXISTS
(SELECT 1 FROM trash_items t WHERE t.record_type='employee' AND t.record_id=e.id)`, employeeID).Scan(&name, &active); e != nil || active != 1 {
		return nil, errors.New("Karyawan tidak ditemukan/aktif")
	}
	if e := accountCategory(c, expenseID, "EXPENSE"); e != nil {
		return nil, e
	}
	var code, cat string
	if e := c.QueryRow("SELECT code,category FROM accounts WHERE id=? AND is_active=1", cashID).Scan(&code, &cat); e != nil || cat != "ASSET" || (code != "1101" && code != "1102") {
		return nil, errors.New("Kas/bank gaji tidak valid")
	}
	if tax > 0 {
		if e := accountCategory(c, taxID, "LIABILITY"); e != nil {
			return nil, e
		}
	}
	if tax < 0 {
		if e := accountCategory(c, refundAccountID, "ASSET"); e != nil {
			return nil, errors.New("Pilih akun aset piutang/lebih bayar PPh 21 untuk mencatat pengembalian")
		}
		var refundCode string
		if e := c.QueryRow("SELECT code FROM accounts WHERE id=?", refundAccountID).Scan(&refundCode); e != nil || refundAccountID == cashID || refundCode == "1101" || refundCode == "1102" {
			return nil, errors.New("Akun pengembalian PPh 21 harus akun aset non-kas khusus piutang/lebih bayar")
		}
	}
	if deduction > 0 {
		if e := accountCategory(c, deductionID, "LIABILITY"); e != nil {
			return nil, e
		}
	}
	lines := make([]models.CreateEntry, 0, 4)
	if gross > 0 {
		lines = append(lines, models.CreateEntry{AccountID: expenseID, Debit: gross})
	}
	lines = append(lines, models.CreateEntry{AccountID: cashID, Credit: net})
	if deduction > 0 {
		lines = append(lines, models.CreateEntry{AccountID: deductionID, Credit: deduction})
	}
	if tax > 0 {
		lines = append(lines, models.CreateEntry{AccountID: taxID, Credit: tax})
	} else if tax < 0 {
		lines = append(lines, models.CreateEntry{AccountID: refundAccountID, Debit: -tax})
	}
	id := uuid.NewString()
	journalTax := tax
	if calculation != nil && tax < 0 {
		journalTax = 0 // Legacy column has a nonnegative CHECK; the signed amount is stored below.
	}
	j, e := createJournalTagged(c, date, "Gaji "+name+" "+month, lines, "", "", func(tx *sql.Tx, j models.Journal) error {
		if calculation != nil {
			current, checkErr := PreviewPayrollTax(tx, employeeID, month, base, allowance, calculation.Pension)
			if checkErr != nil {
				return checkErr
			}
			if current != *calculation {
				return errors.New("Profil atau riwayat payroll berubah setelah pratinjau; hitung ulang sebelum posting")
			}
		}
		_, err := tx.Exec(`INSERT INTO payroll_runs(id,employee_id,month,paid_date,base_salary,allowance,other_deduction,pph21_manual,net_pay,journal_id,posting_key) VALUES(?,?,?,?,?,?,?,?,?,?,?)`, id, employeeID, month, date, base, allowance, deduction, journalTax, net, j.ID, "payroll:"+key)
		if err != nil || calculation == nil {
			return err
		}
		if _, err = tx.Exec("INSERT INTO payroll_tax_details(payroll_id,pension,category,rate_bps,annual_tax,source) VALUES(?,?,?,?,?,?)", id, calculation.Pension, calculation.Category, calculation.RateBPS, calculation.AnnualTax, calculation.Source); err != nil {
			return err
		}
		var refundAccount any
		if tax < 0 {
			refundAccount = refundAccountID
		}
		_, err = tx.Exec("INSERT INTO payroll_tax_adjustments(payroll_id,withholding,refund_account_id) VALUES(?,?,?)", id, tax, refundAccount)
		return err
	})
	if e != nil {
		return nil, e
	}
	return map[string]any{"id": id, "journal_id": j.ID, "net_pay": net}, nil
}
func PayrollHistory(c *sql.DB) ([]PayrollRun, error) {
	rows, e := c.Query(`SELECT p.id,p.employee_id,e.name,p.month,p.paid_date,p.base_salary,p.allowance,p.other_deduction,COALESCE(a.withholding,p.pph21_manual),p.net_pay,p.journal_id FROM payroll_runs p JOIN employees e ON e.id=p.employee_id LEFT JOIN payroll_tax_adjustments a ON a.payroll_id=p.id
WHERE NOT EXISTS (SELECT 1 FROM trash_journal_links x WHERE x.journal_id=p.journal_id)
AND NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='employee' AND t.record_id=p.employee_id)
ORDER BY p.month DESC,e.name LIMIT 10001`)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	out := []PayrollRun{}
	for rows.Next() {
		var r PayrollRun
		if e = rows.Scan(&r.ID, &r.EmployeeID, &r.Name, &r.Month, &r.PaidDate, &r.Base, &r.Allowance, &r.Deduction, &r.Tax, &r.Net, &r.JournalID); e != nil {
			return nil, e
		}
		out = append(out, r)
	}
	if e = rows.Err(); e != nil {
		return nil, e
	}
	if len(out) > 10000 {
		return nil, errors.New("Riwayat gaji terlalu besar")
	}
	return out, nil
}

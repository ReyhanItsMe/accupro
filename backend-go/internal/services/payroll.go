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
	rows, e := c.Query("SELECT id,name,is_active FROM employees ORDER BY name,id")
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
	if e := budgetMonth(month); e != nil {
		return nil, e
	}
	if !validDate(date) || date[:7] < month || !validKey(key) || base < 0 || allowance < 0 || deduction < 0 || tax < 0 || base > safe-allowance {
		return nil, errors.New("Tanggal/nominal/kunci payroll tidak valid")
	}
	gross := base + allowance
	if gross > safe || deduction > gross || tax > gross-deduction || gross-deduction-tax <= 0 {
		return nil, errors.New("Gaji bersih tidak valid")
	}
	var name string
	var active int
	if e := c.QueryRow("SELECT name,is_active FROM employees WHERE id=?", employeeID).Scan(&name, &active); e != nil || active != 1 {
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
	if deduction > 0 {
		if e := accountCategory(c, deductionID, "LIABILITY"); e != nil {
			return nil, e
		}
	}
	net := gross - deduction - tax
	lines := []models.CreateEntry{{AccountID: expenseID, Debit: gross}, {AccountID: cashID, Credit: net}}
	if deduction > 0 {
		lines = append(lines, models.CreateEntry{AccountID: deductionID, Credit: deduction})
	}
	if tax > 0 {
		lines = append(lines, models.CreateEntry{AccountID: taxID, Credit: tax})
	}
	id := uuid.NewString()
	j, e := createJournalTagged(c, date, "Gaji "+name+" "+month, lines, "", "", func(tx *sql.Tx, j models.Journal) error {
		_, err := tx.Exec(`INSERT INTO payroll_runs(id,employee_id,month,paid_date,base_salary,allowance,other_deduction,pph21_manual,net_pay,journal_id,posting_key) VALUES(?,?,?,?,?,?,?,?,?,?,?)`, id, employeeID, month, date, base, allowance, deduction, tax, net, j.ID, "payroll:"+key)
		return err
	})
	if e != nil {
		return nil, e
	}
	return map[string]any{"id": id, "journal_id": j.ID, "net_pay": net}, nil
}
func PayrollHistory(c *sql.DB) ([]PayrollRun, error) {
	rows, e := c.Query(`SELECT p.id,p.employee_id,e.name,p.month,p.paid_date,p.base_salary,p.allowance,p.other_deduction,p.pph21_manual,p.net_pay,p.journal_id FROM payroll_runs p JOIN employees e ON e.id=p.employee_id ORDER BY p.month DESC,e.name LIMIT 10001`)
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

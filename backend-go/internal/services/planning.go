package services

import (
	"database/sql"
	"errors"
	"time"
)

type BudgetRow struct {
	AccountID string `json:"account_id"`
	Code      string `json:"code"`
	Name      string `json:"name"`
	Category  string `json:"category"`
	Budget    int64  `json:"budget"`
	Actual    int64  `json:"actual"`
	Variance  int64  `json:"variance"`
}

func budgetMonth(month string) error {
	t, e := time.Parse("2006-01", month)
	if e != nil || t.Format("2006-01") != month {
		return errors.New("Bulan harus YYYY-MM")
	}
	return nil
}
func SetBudget(c *sql.DB, month, id string, amount int64) (any, error) {
	if e := budgetMonth(month); e != nil {
		return nil, e
	}
	if id == "" || amount < 0 || amount > safe {
		return nil, errors.New("Nominal/akun anggaran tidak valid")
	}
	var category string
	if e := c.QueryRow("SELECT category FROM accounts WHERE id=?", id).Scan(&category); e != nil || category != "REVENUE" && category != "EXPENSE" {
		return nil, errors.New("Anggaran hanya untuk akun pendapatan atau beban")
	}
	var trashed int
	if e := c.QueryRow("SELECT count(*) FROM trash_items WHERE record_type='budget' AND record_id=?", id+"|"+month).Scan(&trashed); e != nil {
		return nil, e
	}
	if trashed > 0 {
		return nil, errors.New("Anggaran bulan ini berada di Sampah; pulihkan atau hapus permanen dahulu")
	}
	_, e := c.Exec(`INSERT INTO budgets(account_id,month,amount) VALUES(?,?,?) ON CONFLICT(account_id,month) DO UPDATE SET amount=excluded.amount`, id, month, amount)
	if e != nil {
		return nil, e
	}
	return map[string]any{"account_id": id, "month": month, "amount": amount}, nil
}
func Budgets(c *sql.DB, month string) ([]BudgetRow, error) {
	out := []BudgetRow{}
	if e := budgetMonth(month); e != nil {
		return out, e
	}
	rows, e := c.Query(`SELECT a.id,a.code,a.name,a.category,b.amount,COALESCE(SUM(CASE WHEN j.transaction_date>=? AND j.transaction_date<? AND (t.kind IS NULL OR t.kind='ADJUSTMENT') THEN CASE WHEN a.category='REVENUE' THEN e.credit-e.debit ELSE e.debit-e.credit END ELSE 0 END),0) FROM budgets b JOIN accounts a ON a.id=b.account_id LEFT JOIN journal_entries e ON e.account_id=a.id LEFT JOIN journals j ON j.id=e.journal_id AND NOT EXISTS (SELECT 1 FROM trash_journal_links x WHERE x.journal_id=j.id) LEFT JOIN journal_tags t ON t.journal_id=j.id WHERE b.month=? AND NOT EXISTS (SELECT 1 FROM trash_items tr WHERE tr.record_type='budget' AND tr.record_id=b.account_id||'|'||b.month) GROUP BY a.id,b.month ORDER BY a.code`, month+"-01", monthEndExclusive(month), month)
	if e != nil {
		return out, e
	}
	defer rows.Close()
	for rows.Next() {
		var r BudgetRow
		if e = rows.Scan(&r.AccountID, &r.Code, &r.Name, &r.Category, &r.Budget, &r.Actual); e != nil {
			return out, e
		}
		r.Variance = r.Actual - r.Budget
		out = append(out, r)
	}
	return out, rows.Err()
}
func monthEndExclusive(month string) string {
	t, _ := time.Parse("2006-01", month)
	return t.AddDate(0, 1, 0).Format("2006-01-02")
}

type Ratios struct {
	Month          string   `json:"month"`
	Assets         int64    `json:"assets"`
	Liabilities    int64    `json:"liabilities"`
	Revenue        int64    `json:"revenue"`
	Expense        int64    `json:"expense"`
	NetProfit      int64    `json:"net_profit"`
	DebtToAssets   *float64 `json:"debt_to_assets"`
	NetMargin      *float64 `json:"net_margin"`
	ReturnOnAssets *float64 `json:"return_on_assets"`
}

func FinancialRatios(c *sql.DB, month string) (Ratios, error) {
	r := Ratios{Month: month}
	if e := budgetMonth(month); e != nil {
		return r, e
	}
	end := monthEndExclusive(month)
	t, _ := time.Parse("2006-01-02", end)
	end = t.AddDate(0, 0, -1).Format("2006-01-02")
	position, e := Balances(c, "", end)
	if e != nil {
		return r, e
	}
	r.Assets = sum(position, "ASSET")
	r.Liabilities = sum(position, "LIABILITY")
	flows, e := balancesTagged(c, month+"-01", end, false)
	if e != nil {
		return r, e
	}
	r.Revenue = sum(flows, "REVENUE")
	r.Expense = sum(flows, "EXPENSE")
	r.NetProfit = r.Revenue - r.Expense
	if r.Assets != 0 {
		v := float64(r.Liabilities) / float64(r.Assets) * 100
		r.DebtToAssets = &v
		v2 := float64(r.NetProfit) / float64(r.Assets) * 100
		r.ReturnOnAssets = &v2
	}
	if r.Revenue != 0 {
		v := float64(r.NetProfit) / float64(r.Revenue) * 100
		r.NetMargin = &v
	}
	return r, nil
}

package services

import (
	"accupro/backend/internal/models"
	"accupro/backend/internal/repositories"
	"database/sql"
	"errors"
	"fmt"
	"github.com/google/uuid"
	"math"
	"strings"
	"time"
)

const safe = int64(9007199254740991)

func validDate(s string) bool {
	t, e := time.Parse("2006-01-02", s)
	return e == nil && t.Format("2006-01-02") == s
}
func rangeDates(a, b string) error {
	if a != "" && !validDate(a) || b != "" && !validDate(b) || a != "" && b != "" && a > b {
		return errors.New("Tanggal awal/akhir tidak valid")
	}
	return nil
}
func Accounts(c *sql.DB) ([]models.Account, error) { return repositories.Accounts(c) }
func CreateAccount(c *sql.DB, a models.Account) (models.Account, error) {
	a.Code = strings.TrimSpace(a.Code)
	a.Name = strings.TrimSpace(a.Name)
	a.Category = strings.ToUpper(strings.TrimSpace(a.Category))
	a.NormalBalance = strings.ToUpper(strings.TrimSpace(a.NormalBalance))
	if len(a.Code) < 1 || len(a.Code) > 16 || strings.Trim(a.Code, "0123456789") != "" || len(a.Name) < 1 || len([]rune(a.Name)) > 120 || !strings.Contains("|ASSET|LIABILITY|EQUITY|REVENUE|EXPENSE|", "|"+a.Category+"|") || a.Category == "" || (a.NormalBalance != "DEBIT" && a.NormalBalance != "CREDIT") {
		return a, errors.New("Kode/nama/kategori/saldo normal akun tidak valid")
	}
	a.ID = uuid.NewString()
	a.IsActive = true
	_, e := c.Exec("INSERT INTO accounts(id,code,name,category,normal_balance) VALUES(?,?,?,?,?)", a.ID, a.Code, a.Name, a.Category, a.NormalBalance)
	return a, e
}
func Entries(c *sql.DB, id string) ([]models.JournalEntry, error) {
	r, e := c.Query("SELECT e.id,e.journal_id,e.account_id,a.code,a.name,e.debit,e.credit,e.memo FROM journal_entries e JOIN accounts a ON a.id=e.account_id WHERE e.journal_id=? ORDER BY e.rowid", id)
	if e != nil {
		return nil, e
	}
	defer r.Close()
	out := []models.JournalEntry{}
	for r.Next() {
		var v models.JournalEntry
		if e = r.Scan(&v.ID, &v.JournalID, &v.AccountID, &v.AccountCode, &v.AccountName, &v.Debit, &v.Credit, &v.Memo); e != nil {
			return nil, e
		}
		out = append(out, v)
	}
	return out, r.Err()
}
func Journals(c *sql.DB, search, start, end string, limit, offset int) ([]models.Journal, error) {
	if e := rangeDates(start, end); e != nil {
		return nil, e
	}
	if len(search) > 100 || limit < 1 || limit > 500 || offset < 0 || offset > 100000 {
		return nil, errors.New("Filter jurnal tidak valid")
	}
	rows, e := c.Query(`SELECT j.id,j.reference_no,j.transaction_date,j.description,j.created_at,COALESCE(t.kind,'') FROM journals j LEFT JOIN journal_tags t ON t.journal_id=j.id WHERE NOT EXISTS (SELECT 1 FROM trash_journal_links x WHERE x.journal_id=j.id) AND (?='' OR description LIKE '%'||?||'%' OR reference_no LIKE '%'||?||'%') AND (?='' OR transaction_date>=?) AND (?='' OR transaction_date<=?) ORDER BY transaction_date DESC,created_at DESC,id DESC LIMIT ? OFFSET ?`, search, search, search, start, start, end, end, limit, offset)
	if e != nil {
		return nil, e
	}
	out := []models.Journal{}
	for rows.Next() {
		var j models.Journal
		if e = rows.Scan(&j.ID, &j.ReferenceNo, &j.TransactionDate, &j.Description, &j.CreatedAt, &j.Kind); e != nil {
			break
		}
		out = append(out, j)
	}
	if e == nil {
		e = rows.Err()
	}
	rows.Close()
	if e != nil {
		return nil, e
	}
	for i := range out {
		out[i].Entries, e = Entries(c, out[i].ID)
		if e != nil {
			return nil, e
		}
	}
	return out, nil
}
func CreateJournal(c *sql.DB, date, description string, lines []models.CreateEntry) (models.Journal, error) {
	return createJournalTagged(c, date, description, lines, "", "", nil)
}
func createJournalTagged(c *sql.DB, date, description string, lines []models.CreateEntry, tag, key string, after func(*sql.Tx, models.Journal) error) (models.Journal, error) {
	j := models.Journal{}
	description = strings.TrimSpace(description)
	if !validDate(date) || len([]rune(description)) < 1 || len([]rune(description)) > 500 || len(lines) < 2 || len(lines) > 100 {
		return j, errors.New("Tanggal/keterangan/baris jurnal tidak valid")
	}
	if e := Closed(c, date); e != nil {
		return j, e
	}
	j = models.Journal{ID: uuid.NewString(), TransactionDate: date, Description: description, CreatedAt: time.Now().UTC().Format(time.RFC3339Nano), Entries: []models.JournalEntry{}}
	j.ReferenceNo = fmt.Sprintf("JRN-%s-%s", strings.ReplaceAll(date, "-", ""), j.ID)
	var debit, credit int64
	for _, line := range lines {
		if line.Debit < 0 || line.Credit < 0 || (line.Debit > 0) == (line.Credit > 0) || line.Debit > safe || line.Credit > safe || line.Memo != nil && len(*line.Memo) > 500 {
			return models.Journal{}, errors.New("Baris debit/kredit tidak valid")
		}
		var a models.Account
		var active int
		e := c.QueryRow("SELECT id,code,name,category,normal_balance,is_active FROM accounts WHERE id=?", line.AccountID).Scan(&a.ID, &a.Code, &a.Name, &a.Category, &a.NormalBalance, &active)
		if e != nil || active != 1 {
			return models.Journal{}, errors.New("Akun tidak aktif/tidak ditemukan")
		}
		if a.Code == "1102" {
			var locked int
			if e = c.QueryRow(`SELECT count(*) FROM bank_reconciliations b WHERE b.as_of>=?
AND NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='bank_reconciliation' AND t.record_id=b.as_of)`, date).Scan(&locked); e != nil {
				return models.Journal{}, e
			}
			if locked > 0 {
				return models.Journal{}, errors.New("Tanggal bank sudah direkonsiliasi")
			}
		}
		if debit > safe-line.Debit || credit > safe-line.Credit {
			return models.Journal{}, errors.New("Jumlah melampaui batas aman")
		}
		debit += line.Debit
		credit += line.Credit
		j.Entries = append(j.Entries, models.JournalEntry{ID: uuid.NewString(), JournalID: j.ID, AccountID: a.ID, AccountCode: a.Code, AccountName: a.Name, Debit: line.Debit, Credit: line.Credit, Memo: line.Memo})
	}
	if debit == 0 || debit != credit {
		return models.Journal{}, errors.New("Jurnal tidak seimbang")
	}
	tx, e := c.Begin()
	if e != nil {
		return j, e
	}
	defer tx.Rollback()
	if _, e = tx.Exec("INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES(?,?,?,?,?)", j.ID, j.ReferenceNo, j.TransactionDate, j.Description, j.CreatedAt); e != nil {
		return j, e
	}
	for _, v := range j.Entries {
		if _, e = tx.Exec("INSERT INTO journal_entries(id,journal_id,account_id,debit,credit,memo) VALUES(?,?,?,?,?,?)", v.ID, v.JournalID, v.AccountID, v.Debit, v.Credit, v.Memo); e != nil {
			return j, e
		}
	}
	if tag != "" {
		if _, e = tx.Exec("INSERT INTO journal_tags(journal_id,kind,posting_key) VALUES(?,?,?)", j.ID, tag, key); e != nil {
			return j, e
		}
	}
	if after != nil {
		if e = after(tx, j); e != nil {
			return j, e
		}
	}
	return j, tx.Commit()
}
func Balances(c *sql.DB, start, end string) ([]models.ReportRow, error) {
	return balancesTagged(c, start, end, true)
}
func balancesTagged(c *sql.DB, start, end string, includeClosing bool) ([]models.ReportRow, error) {
	include := 0
	if includeClosing {
		include = 1
	}
	rows, e := c.Query(`SELECT a.id,a.code,a.name,a.category,COALESCE(SUM(CASE WHEN a.category IN ('ASSET','EXPENSE') THEN e.debit-e.credit ELSE e.credit-e.debit END),0) FROM accounts a LEFT JOIN journal_entries e ON e.account_id=a.id LEFT JOIN journals j ON j.id=e.journal_id AND (?='' OR j.transaction_date>=?) AND (?='' OR j.transaction_date<=?) AND NOT EXISTS (SELECT 1 FROM trash_journal_links x WHERE x.journal_id=j.id) LEFT JOIN journal_tags t ON t.journal_id=j.id WHERE j.id IS NOT NULL AND (?=1 OR t.kind IS NULL OR t.kind='ADJUSTMENT') GROUP BY a.id,a.code,a.name,a.category ORDER BY a.code`, start, start, end, end, include)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	out := []models.ReportRow{}
	for rows.Next() {
		var v models.ReportRow
		if e = rows.Scan(&v.AccountID, &v.Code, &v.Name, &v.Category, &v.Balance); e != nil {
			return nil, e
		}
		out = append(out, v)
	}
	return out, rows.Err()
}
func sum(rows []models.ReportRow, category string) int64 {
	var v int64
	for _, r := range rows {
		if r.Category == category {
			v += r.Balance
		}
	}
	return v
}
func Dashboard(c *sql.DB, month string) (models.DashboardSummary, error) {
	result := models.DashboardSummary{}
	d, e := time.Parse("2006-01", month)
	if e != nil || d.Format("2006-01") != month {
		return result, errors.New("Bulan harus YYYY-MM")
	}
	all, e := Balances(c, "", "")
	if e != nil {
		return result, e
	}
	for _, r := range all {
		if strings.HasPrefix(r.Code, "11") {
			result.CashBalance += r.Balance
		}
	}
	rows, e := balancesTagged(c, d.Format("2006-01-02"), d.AddDate(0, 1, -1).Format("2006-01-02"), false)
	if e != nil {
		return result, e
	}
	result.MonthlyRevenue = sum(rows, "REVENUE")
	result.MonthlyExpense = sum(rows, "EXPENSE")
	result.NetProfit = result.MonthlyRevenue - result.MonthlyExpense
	result.RecentJournals, e = Journals(c, "", "", "", 5, 0)
	return result, e
}
func Report(c *sql.DB, typ, start, end string) (models.FinancialReport, error) {
	v := models.FinancialReport{ReportType: typ, Rows: []models.ReportRow{}}
	if typ != "PROFIT_LOSS" && typ != "BALANCE_SHEET" {
		return v, errors.New("Jenis laporan tidak valid")
	}
	if e := rangeDates(start, end); e != nil {
		return v, e
	}
	if start != "" {
		v.StartDate = &start
	}
	if end != "" {
		v.EndDate = &end
	}
	if typ == "BALANCE_SHEET" {
		start = ""
	}
	rows, e := balancesTagged(c, start, end, typ == "BALANCE_SHEET")
	if e != nil {
		return v, e
	}
	v.Rows = rows
	v.Revenue = sum(rows, "REVENUE")
	v.Expense = sum(rows, "EXPENSE")
	v.NetProfit = v.Revenue - v.Expense
	v.Assets = sum(rows, "ASSET")
	v.Liabilities = sum(rows, "LIABILITY")
	v.Equity = sum(rows, "EQUITY") + v.NetProfit
	return v, nil
}
func Ledger(c *sql.DB, id, start, end string) ([]models.LedgerRow, error) {
	if e := rangeDates(start, end); e != nil {
		return nil, e
	}
	var normal string
	if e := c.QueryRow("SELECT normal_balance FROM accounts WHERE id=?", id).Scan(&normal); e != nil {
		return nil, e
	}
	rows, e := c.Query(`SELECT j.id,j.reference_no,j.transaction_date,j.description,e.debit,e.credit FROM journal_entries e JOIN journals j ON j.id=e.journal_id WHERE e.account_id=? AND (?='' OR j.transaction_date<=?) AND NOT EXISTS (SELECT 1 FROM trash_journal_links x WHERE x.journal_id=j.id) ORDER BY j.transaction_date ASC,j.created_at ASC,j.id ASC,e.rowid ASC`, id, end, end)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	out := []models.LedgerRow{}
	var running int64
	for rows.Next() {
		var v models.LedgerRow
		if e = rows.Scan(&v.JournalID, &v.ReferenceNo, &v.TransactionDate, &v.Description, &v.Debit, &v.Credit); e != nil {
			return nil, e
		}
		change := v.Debit - v.Credit
		if normal == "CREDIT" {
			change = -change
		}
		if change > 0 && running > math.MaxInt64-change || change < 0 && running < math.MinInt64-change {
			return nil, errors.New("Saldo melampaui i64")
		}
		running += change
		v.RunningBalance = running
		if start == "" || v.TransactionDate >= start {
			out = append(out, v)
		}
	}
	return out, rows.Err()
}

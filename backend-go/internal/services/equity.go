package services

import (
	"database/sql"
	"errors"
	"time"
)

type EquityStatement struct {
	StartDate       string `json:"start_date"`
	EndDate         string `json:"end_date"`
	Opening         int64  `json:"opening"`
	CapitalMovement int64  `json:"capital_movement"`
	NetProfit       int64  `json:"net_profit"`
	Ending          int64  `json:"ending"`
}

func EquityChanges(c *sql.DB, start, end string) (EquityStatement, error) {
	out := EquityStatement{StartDate: start, EndDate: end}
	if !validDate(start) || !validDate(end) || start > end {
		return out, errors.New("Rentang tanggal tidak valid")
	}
	d, _ := time.Parse("2006-01-02", start)
	prev := d.AddDate(0, 0, -1).Format("2006-01-02")
	opening, e := Balances(c, "", prev)
	if e != nil {
		return out, e
	}
	out.Opening = sum(opening, "EQUITY") + sum(opening, "REVENUE") - sum(opening, "EXPENSE")
	// Closing entries are transfers between earnings and equity, not new capital.
	var expense int64
	e = c.QueryRow(`SELECT COALESCE(SUM(CASE WHEN a.category='EQUITY' THEN e.credit-e.debit ELSE 0 END),0),COALESCE(SUM(CASE WHEN a.category='REVENUE' THEN e.credit-e.debit ELSE 0 END),0),COALESCE(SUM(CASE WHEN a.category='EXPENSE' THEN e.debit-e.credit ELSE 0 END),0) FROM journal_entries e JOIN accounts a ON a.id=e.account_id JOIN journals j ON j.id=e.journal_id LEFT JOIN journal_tags t ON t.journal_id=j.id WHERE j.transaction_date BETWEEN ? AND ? AND (t.kind IS NULL OR t.kind='ADJUSTMENT')`, start, end).Scan(&out.CapitalMovement, &out.NetProfit, &expense)
	if e != nil {
		return out, e
	}
	out.NetProfit -= expense
	out.Ending = out.Opening + out.CapitalMovement + out.NetProfit
	return out, nil
}

package services

import (
	"database/sql"
	"errors"
	"time"
)

type EquityMovement struct {
	ID          string `json:"id"`
	Date        string `json:"date"`
	Description string `json:"description"`
	Amount      int64  `json:"amount"`
}

type EquityStatement struct {
	StartDate       string           `json:"start_date"`
	EndDate         string           `json:"end_date"`
	Opening         int64            `json:"opening"`
	CapitalMovement int64            `json:"capital_movement"`
	NetProfit       int64            `json:"net_profit"`
	Ending          int64            `json:"ending"`
	Movements       []EquityMovement `json:"movements"`
}

func EquityChanges(c *sql.DB, start, end string) (EquityStatement, error) {
	out := EquityStatement{StartDate: start, EndDate: end, Movements: []EquityMovement{}}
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
	e = c.QueryRow(`SELECT COALESCE(SUM(CASE WHEN a.category='EQUITY' THEN e.credit-e.debit ELSE 0 END),0),COALESCE(SUM(CASE WHEN a.category='REVENUE' THEN e.credit-e.debit ELSE 0 END),0),COALESCE(SUM(CASE WHEN a.category='EXPENSE' THEN e.debit-e.credit ELSE 0 END),0) FROM journal_entries e JOIN accounts a ON a.id=e.account_id JOIN journals j ON j.id=e.journal_id LEFT JOIN journal_tags t ON t.journal_id=j.id WHERE j.transaction_date BETWEEN ? AND ? AND NOT EXISTS (SELECT 1 FROM trash_journal_links x WHERE x.journal_id=j.id) AND (t.kind IS NULL OR t.kind='ADJUSTMENT')`, start, end).Scan(&out.CapitalMovement, &out.NetProfit, &expense)
	if e != nil {
		return out, e
	}
	out.NetProfit -= expense
	out.Ending = out.Opening + out.CapitalMovement + out.NetProfit
	rows, e := c.Query(`SELECT j.id,j.transaction_date,j.description,COALESCE(SUM(e.credit-e.debit),0)
FROM journal_entries e JOIN journals j ON j.id=e.journal_id JOIN accounts a ON a.id=e.account_id
LEFT JOIN journal_tags t ON t.journal_id=j.id
WHERE a.category='EQUITY' AND j.transaction_date BETWEEN ? AND ?
AND NOT EXISTS (SELECT 1 FROM trash_journal_links x WHERE x.journal_id=j.id)
AND (t.kind IS NULL OR t.kind='ADJUSTMENT')
GROUP BY j.id,j.transaction_date,j.description HAVING SUM(e.credit-e.debit)<>0
ORDER BY j.transaction_date DESC,j.id DESC LIMIT 10001`, start, end)
	if e != nil {
		return out, e
	}
	defer rows.Close()
	for rows.Next() {
		var movement EquityMovement
		if e = rows.Scan(&movement.ID, &movement.Date, &movement.Description, &movement.Amount); e != nil {
			return out, e
		}
		out.Movements = append(out.Movements, movement)
	}
	if e = rows.Err(); e != nil {
		return out, e
	}
	if len(out.Movements) > 10000 {
		return EquityStatement{}, errors.New("Terlalu banyak transaksi modal untuk ditampilkan")
	}
	return out, nil
}

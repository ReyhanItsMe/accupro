package shop

import (
	"accupro/backend/internal/services"
	"database/sql"
	"errors"
)

// ShopReport summarises cashier activity between two transaction dates (inclusive).
// Sales are grouped by sale date and returns by return date. Gross profit = revenue without PPN minus stored HPP.
type ShopReport struct {
	From        string              `json:"from"`
	To          string              `json:"to"`
	SalesCount  int64               `json:"sales_count"`
	VoidCount   int64               `json:"void_count"`
	ReturnCount int64               `json:"return_count"`
	GrossSales  int64               `json:"gross_sales"`
	Discount    int64               `json:"discount"`
	Tax         int64               `json:"tax"`
	Revenue     int64               `json:"revenue"`
	COGS        int64               `json:"cogs"`
	GrossProfit int64               `json:"gross_profit"`
	CreditSales int64               `json:"credit_sales"`
	Payments    []ShopReportPayment `json:"payments"`
	Refunds     []ShopReportPayment `json:"refunds"`
}

type ShopReportPayment struct {
	Method string `json:"method"`
	Amount int64  `json:"amount"`
}

func ShopSalesReport(c *sql.DB, from, to string) (ShopReport, error) {
	if !services.ValidDate(from) || !services.ValidDate(to) || from > to {
		return ShopReport{}, errors.New("Rentang tanggal laporan tidak valid")
	}
	r := ShopReport{From: from, To: to, Payments: []ShopReportPayment{}, Refunds: []ShopReportPayment{}}
	var salesTax, salesRevenue, retAmount, retCost, retTax, salesCOGS int64
	if err := c.QueryRow(`SELECT COUNT(*),COALESCE(SUM(total),0),COALESCE(SUM(discount_total),0),COALESCE(SUM(tax_total),0),COALESCE(SUM(total-tax_total),0)
FROM shop_sales WHERE status='COMPLETED' AND transaction_date BETWEEN ? AND ?`, from, to).
		Scan(&r.SalesCount, &r.GrossSales, &r.Discount, &salesTax, &salesRevenue); err != nil {
		return r, err
	}
	if err := c.QueryRow("SELECT COUNT(*) FROM shop_sales WHERE status='VOID' AND transaction_date BETWEEN ? AND ?", from, to).Scan(&r.VoidCount); err != nil {
		return r, err
	}
	if err := c.QueryRow(`SELECT COALESCE(SUM(l.cost_amount),0) FROM shop_sale_lines l JOIN shop_sales s ON s.id=l.sale_id
WHERE s.status='COMPLETED' AND s.transaction_date BETWEEN ? AND ?`, from, to).Scan(&salesCOGS); err != nil {
		return r, err
	}
	if err := c.QueryRow("SELECT COUNT(*),COALESCE(SUM(amount),0),COALESCE(SUM(cost_amount),0) FROM shop_returns WHERE transaction_date BETWEEN ? AND ?", from, to).
		Scan(&r.ReturnCount, &retAmount, &retCost); err != nil {
		return r, err
	}
	if err := c.QueryRow(`SELECT COALESCE(SUM(rl.tax_amount),0) FROM shop_return_lines rl JOIN shop_returns x ON x.id=rl.return_id
WHERE x.transaction_date BETWEEN ? AND ?`, from, to).Scan(&retTax); err != nil {
		return r, err
	}
	if err := c.QueryRow(`SELECT COALESCE(SUM(p.amount),0) FROM shop_sale_payments p JOIN shop_sales s ON s.id=p.sale_id
WHERE s.status='COMPLETED' AND p.method='CREDIT' AND s.transaction_date BETWEEN ? AND ?`, from, to).Scan(&r.CreditSales); err != nil {
		return r, err
	}
	r.Tax = salesTax - retTax
	r.Revenue = salesRevenue - (retAmount - retTax)
	r.COGS = salesCOGS - retCost
	r.GrossProfit = r.Revenue - r.COGS
	if err := scanReportPayments(c, &r.Payments, `SELECT p.method,SUM(p.amount) FROM shop_sale_payments p JOIN shop_sales s ON s.id=p.sale_id
WHERE s.status='COMPLETED' AND s.transaction_date BETWEEN ? AND ? GROUP BY p.method ORDER BY p.method`, from, to); err != nil {
		return r, err
	}
	if err := scanReportPayments(c, &r.Refunds, `SELECT refund_method,SUM(amount) FROM shop_returns WHERE transaction_date BETWEEN ? AND ? GROUP BY refund_method ORDER BY refund_method`, from, to); err != nil {
		return r, err
	}
	return r, nil
}

func scanReportPayments(c *sql.DB, out *[]ShopReportPayment, query string, args ...any) error {
	rows, err := c.Query(query, args...)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var p ShopReportPayment
		if err := rows.Scan(&p.Method, &p.Amount); err != nil {
			return err
		}
		*out = append(*out, p)
	}
	return rows.Err()
}

// ShopCustomerReceivables lists open credit items owed by a cashier customer.
type ShopReceivable struct {
	ID        string `json:"id"`
	Date      string `json:"transaction_date"`
	DueDate   string `json:"due_date"`
	Amount    int64  `json:"amount"`
	Settled   int64  `json:"settled"`
	Remaining int64  `json:"remaining"`
}

func ShopCustomerReceivables(c *sql.DB, customerID string) ([]ShopReceivable, error) {
	rows, err := c.Query(`SELECT i.id,COALESCE(j.transaction_date,''),i.due_date,i.amount,i.settled
FROM open_items i JOIN shop_customers cu ON cu.name=i.party LEFT JOIN journals j ON j.id=i.origin_journal_id
WHERE cu.id=? AND i.kind='AR' AND i.amount>i.settled AND NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='open_item' AND t.record_id=i.id)
ORDER BY i.due_date,i.id`, customerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ShopReceivable{}
	for rows.Next() {
		var r ShopReceivable
		if err := rows.Scan(&r.ID, &r.Date, &r.DueDate, &r.Amount, &r.Settled); err != nil {
			return nil, err
		}
		r.Remaining = r.Amount - r.Settled
		out = append(out, r)
	}
	return out, rows.Err()
}

// PayShopReceivable records a customer payment against one open credit item. Cash and bank accounts follow the method.
func PayShopReceivable(c *sql.DB, itemID, method, date, key string, amount int64) (any, error) {
	code := map[string]string{"CASH": "1101", "TRANSFER": "1102", "QRIS": "1102", "DEBIT": "1102"}[method]
	if code == "" {
		return nil, errors.New("Metode pembayaran piutang harus CASH, TRANSFER, QRIS, atau DEBIT")
	}
	cashID, err := activeAccountIDByCode(c, code)
	if err != nil {
		return nil, err
	}
	return services.PayOpenItem(c, itemID, date, cashID, key, amount)
}

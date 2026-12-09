package shop

import (
	"accupro/backend/internal/services"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"accupro/backend/internal/db"
	"accupro/backend/internal/models"

	"github.com/google/uuid"
)

// Returns (retur) restore part of a completed sale. Refund and revenue follow the sale's PPN mode:
// INCLUSIVE prices already contain tax, EXCLUSIVE adds tax on top. Credit sales cannot be returned yet.

const shopMaxReturnLines = 100

var shopRefundCodes = map[string]string{"CASH": "1101", "TRANSFER": "1102", "QRIS": "1102", "DEBIT": "1102"}

type ShopReturnLineInput struct {
	SaleLineID string `json:"sale_line_id"`
	Quantity   int64  `json:"quantity"`
}

type ShopReturnInput struct {
	Key          string                `json:"idempotency_key"`
	SaleID       string                `json:"sale_id"`
	Date         string                `json:"transaction_date"`
	Reason       string                `json:"reason"`
	RefundMethod string                `json:"refund_method"`
	Lines        []ShopReturnLineInput `json:"lines"`
}

type ShopReturnLine struct {
	ID          string `json:"id"`
	SaleLineID  string `json:"sale_line_id"`
	ProductName string `json:"product_name"`
	Quantity    int64  `json:"quantity"`
	Net         int64  `json:"net"`
	Tax         int64  `json:"tax"`
	Cost        int64  `json:"cost"`
}

type ShopReturn struct {
	ID           string           `json:"id"`
	SaleID       string           `json:"sale_id"`
	Date         string           `json:"transaction_date"`
	Reason       string           `json:"reason"`
	RefundMethod string           `json:"refund_method"`
	Amount       int64            `json:"amount"`
	Cost         int64            `json:"cost_amount"`
	JournalID    string           `json:"journal_id"`
	CreatedAt    string           `json:"created_at"`
	Lines        []ShopReturnLine `json:"lines"`
}

func shopReturnDetail(q services.SQLRunner, id string) (ShopReturn, error) {
	var r ShopReturn
	if err := q.QueryRow(`SELECT id,sale_id,transaction_date,reason,refund_method,amount,cost_amount,journal_id,created_at FROM shop_returns WHERE id=?`, id).
		Scan(&r.ID, &r.SaleID, &r.Date, &r.Reason, &r.RefundMethod, &r.Amount, &r.Cost, &r.JournalID, &r.CreatedAt); err != nil {
		return r, err
	}
	rows, err := q.Query(`SELECT rl.id,rl.sale_line_id,sl.name_snapshot,rl.quantity,rl.net_amount,rl.tax_amount,rl.cost_amount
FROM shop_return_lines rl JOIN shop_sale_lines sl ON sl.id=rl.sale_line_id WHERE rl.return_id=? ORDER BY rl.rowid`, id)
	if err != nil {
		return r, err
	}
	defer rows.Close()
	r.Lines = []ShopReturnLine{}
	for rows.Next() {
		var l ShopReturnLine
		if err := rows.Scan(&l.ID, &l.SaleLineID, &l.ProductName, &l.Quantity, &l.Net, &l.Tax, &l.Cost); err != nil {
			return r, err
		}
		r.Lines = append(r.Lines, l)
	}
	return r, rows.Err()
}

// ShopReturnsForSale lists the returns made against one sale, oldest first.
func ShopReturnsForSale(c *sql.DB, saleID string) ([]ShopReturn, error) {
	rows, err := c.Query("SELECT id FROM shop_returns WHERE sale_id=? ORDER BY created_at,id", saleID)
	if err != nil {
		return nil, err
	}
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return nil, err
		}
		ids = append(ids, id)
	}
	rows.Close()
	out := []ShopReturn{}
	for _, id := range ids {
		r, err := shopReturnDetail(c, id)
		if err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, nil
}

// restoreInventoryTx puts returned units back at their original cost. FIFO returns become layers dated on the return.
func restoreInventoryTx(tx *sql.Tx, itemID, method string, qty, cost int64, date string) error {
	res, err := tx.Exec("UPDATE inventory_items SET quantity=quantity+?,total_cost=total_cost+? WHERE id=?", qty, cost, itemID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return errors.New("Item persediaan tidak ditemukan")
	}
	if method != "FIFO" {
		return nil
	}
	unit := cost / qty
	if qty > 1 {
		if _, err := tx.Exec("INSERT INTO inventory_layers(id,item_id,remaining_qty,unit_cost,purchased_at) VALUES(?,?,?,?,?)", uuid.NewString(), itemID, qty-1, unit, date); err != nil {
			return err
		}
	}
	// The last unit takes the rounding remainder so the layers always add up to the restored cost.
	last := cost - unit*(qty-1)
	_, err = tx.Exec("INSERT INTO inventory_layers(id,item_id,remaining_qty,unit_cost,purchased_at) VALUES(?,?,1,?,?)", uuid.NewString(), itemID, last, date)
	return err
}

type shopReturnPriced struct {
	saleLineID string
	productID  string
	itemID     string
	method     string
	name       string
	qty        int64
	net        int64
	tax        int64
	cost       int64
	refund     int64
	revenue    int64
	vat        int64
	invAcc     string
	cogsAcc    string
}

// CreateShopReturn records a partial or full return in one transaction: journal, refund, restored stock, and line counters.
func CreateShopReturn(c *sql.DB, in ShopReturnInput) (ShopReturn, error) {
	if !services.ValidKey(in.Key) {
		return ShopReturn{}, errors.New("Kunci retur tidak valid")
	}
	if !services.ValidDate(in.Date) {
		return ShopReturn{}, errors.New("Tanggal retur tidak valid")
	}
	if in.SaleID == "" {
		return ShopReturn{}, errors.New("Transaksi yang diretur wajib dipilih")
	}
	in.Reason = strings.TrimSpace(in.Reason)
	if n := runeCount(in.Reason); n < 3 || n > 300 {
		return ShopReturn{}, errors.New("Alasan retur wajib diisi (3 sampai 300 karakter)")
	}
	refundCode, ok := shopRefundCodes[in.RefundMethod]
	if !ok {
		return ShopReturn{}, errors.New("Metode pengembalian dana harus CASH, TRANSFER, QRIS, atau DEBIT")
	}
	if len(in.Lines) < 1 || len(in.Lines) > shopMaxReturnLines {
		return ShopReturn{}, fmt.Errorf("Retur harus berisi 1 sampai %d baris", shopMaxReturnLines)
	}
	var existing string
	if err := c.QueryRow("SELECT id FROM shop_returns WHERE idempotency_key=?", in.Key).Scan(&existing); err == nil {
		return shopReturnDetail(c, existing)
	} else if !errors.Is(err, sql.ErrNoRows) {
		return ShopReturn{}, err
	}
	qtyBy := map[string]int64{}
	var order []string
	for _, l := range in.Lines {
		if l.SaleLineID == "" || l.Quantity < 1 || l.Quantity > services.SafeMax {
			return ShopReturn{}, errors.New("Jumlah retur harus bilangan bulat lebih dari nol")
		}
		if _, seen := qtyBy[l.SaleLineID]; !seen {
			order = append(order, l.SaleLineID)
		}
		qtyBy[l.SaleLineID] += l.Quantity
		if qtyBy[l.SaleLineID] > services.SafeMax {
			return ShopReturn{}, errors.New("Jumlah retur melampaui batas aman")
		}
	}
	if err := db.EnsureShopAccounts(c); err != nil {
		return ShopReturn{}, err
	}
	accs, err := shopAccounts(c)
	if err != nil {
		return ShopReturn{}, err
	}
	revenueID, err := activeAccountIDByCode(c, "4101")
	if err != nil {
		return ShopReturn{}, err
	}
	refundID, err := activeAccountIDByCode(c, refundCode)
	if err != nil {
		return ShopReturn{}, err
	}
	vatID := accs["vat_output"]
	if vatID == "" {
		return ShopReturn{}, errors.New("Akun PPN keluaran belum disiapkan")
	}

	var saleNumber, saleDate, status, shiftID, mode string
	if err := c.QueryRow(`SELECT s.number,s.transaction_date,s.status,COALESCE(s.shift_id,''),COALESCE(r.mode,'')
FROM shop_sales s LEFT JOIN shop_tax_rules r ON r.id=s.tax_rule_id WHERE s.id=?`, in.SaleID).
		Scan(&saleNumber, &saleDate, &status, &shiftID, &mode); err != nil {
		return ShopReturn{}, errors.New("Transaksi tidak ditemukan")
	}
	if status != "COMPLETED" {
		return ShopReturn{}, errors.New("Transaksi ini sudah dibatalkan")
	}
	if in.Date < saleDate {
		return ShopReturn{}, errors.New("Tanggal retur tidak boleh sebelum tanggal transaksi")
	}
	if shiftID != "" {
		var open int
		if err := c.QueryRow("SELECT count(*) FROM shop_shifts WHERE id=? AND closed_at IS NULL", shiftID).Scan(&open); err != nil {
			return ShopReturn{}, err
		}
		if open == 0 {
			return ShopReturn{}, errors.New("Shift transaksi ini sudah ditutup; retur ditolak")
		}
	}
	var credit int
	if err := c.QueryRow("SELECT count(*) FROM shop_sale_payments WHERE sale_id=? AND method='CREDIT'", in.SaleID).Scan(&credit); err != nil {
		return ShopReturn{}, err
	}
	if credit > 0 {
		return ShopReturn{}, errors.New("Retur penjualan kredit belum didukung; batalkan transaksi atau tunggu fitur piutang berikutnya")
	}
	if err := services.PeriodClosed(c, in.Date); err != nil {
		return ShopReturn{}, err
	}

	var priced []shopReturnPriced
	var refundTotal, costTotal int64
	for _, id := range order {
		qty := qtyBy[id]
		var saleID, productID, name string
		var itemID sql.NullString
		var quantity, returnedQty, netAmt, taxAmt, costAmt, returnedCost int64
		if err := c.QueryRow(`SELECT sale_id,product_id,inventory_item_id,name_snapshot,quantity,returned_qty,net_amount,tax_amount,cost_amount,returned_cost
FROM shop_sale_lines WHERE id=?`, id).
			Scan(&saleID, &productID, &itemID, &name, &quantity, &returnedQty, &netAmt, &taxAmt, &costAmt, &returnedCost); err != nil {
			return ShopReturn{}, errors.New("Baris transaksi tidak ditemukan")
		}
		if saleID != in.SaleID {
			return ShopReturn{}, errors.New("Baris yang dipilih bukan milik transaksi ini")
		}
		remaining := quantity - returnedQty
		if qty > remaining {
			return ShopReturn{}, fmt.Errorf("Jumlah retur %s melebihi sisa yang bisa diretur (%d)", name, remaining)
		}
		var retNet, retTax int64
		if err := c.QueryRow("SELECT COALESCE(SUM(net_amount),0),COALESCE(SUM(tax_amount),0) FROM shop_return_lines WHERE sale_line_id=?", id).Scan(&retNet, &retTax); err != nil {
			return ShopReturn{}, err
		}
		p := shopReturnPriced{saleLineID: id, productID: productID, name: name, qty: qty}
		if qty == remaining {
			// The last return takes whatever is left, so repeated partial returns never drift by rounding.
			p.net, p.tax, p.cost = netAmt-retNet, taxAmt-retTax, costAmt-returnedCost
		} else {
			p.net = shopMulDiv(netAmt, qty, quantity)
			p.tax = shopMulDiv(taxAmt, qty, quantity)
			p.cost = shopMulDiv(costAmt, qty, quantity)
		}
		if p.net < 0 || p.tax < 0 || p.cost < 0 {
			return ShopReturn{}, errors.New("Nilai retur tidak konsisten dengan transaksi")
		}
		if mode != "" {
			p.vat = p.tax
		}
		p.refund = p.net
		if mode == "EXCLUSIVE" {
			p.refund += p.tax
		}
		p.revenue = p.refund - p.vat
		if itemID.Valid {
			var method string
			var trashed int
			if err := c.QueryRow(`SELECT i.method,i.inventory_account_id,i.cogs_account_id,
EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='inventory_item' AND t.record_id=i.id)
FROM inventory_items i WHERE i.id=?`, itemID.String).Scan(&method, &p.invAcc, &p.cogsAcc, &trashed); err != nil {
				return ShopReturn{}, fmt.Errorf("Stok %s tidak ditemukan", name)
			}
			if trashed == 1 {
				return ShopReturn{}, fmt.Errorf("Stok %s ada di Sampah; pulihkan dahulu", name)
			}
			p.itemID, p.method = itemID.String, method
			var last string
			if err := c.QueryRow(services.LastStockDateSQL, itemID.String, itemID.String).Scan(&last); err != nil {
				return ShopReturn{}, err
			}
			if in.Date < last {
				return ShopReturn{}, errors.New("Mutasi stok harus mengikuti urutan tanggal; tidak boleh mundur")
			}
		} else if p.cost != 0 {
			return ShopReturn{}, errors.New("Nilai HPP baris non-stok tidak konsisten")
		}
		refundTotal += p.refund
		costTotal += p.cost
		priced = append(priced, p)
	}
	if refundTotal < 1 {
		return ShopReturn{}, errors.New("Nilai retur harus lebih dari nol")
	}

	var jorder []string
	sums := map[string]*shopAmount{}
	var revTotal, vatTotal int64
	for _, p := range priced {
		revTotal += p.revenue
		vatTotal += p.vat
		if p.cost > 0 {
			addJournalSide(&jorder, sums, p.invAcc, p.cost, 0)
			addJournalSide(&jorder, sums, p.cogsAcc, 0, p.cost)
		}
	}
	if revTotal > 0 {
		addJournalSide(&jorder, sums, revenueID, revTotal, 0)
	}
	if vatTotal > 0 {
		addJournalSide(&jorder, sums, vatID, vatTotal, 0)
	}
	addJournalSide(&jorder, sums, refundID, 0, refundTotal)
	if len(jorder) > shopMaxSaleLines {
		return ShopReturn{}, errors.New("Retur terlalu rumit; pecah menjadi beberapa retur")
	}
	var jlines []models.CreateEntry
	for _, key := range jorder {
		e := sums[key]
		jlines = append(jlines, models.CreateEntry{AccountID: e.account, Debit: e.debit, Credit: e.credit})
	}

	retID := uuid.NewString()
	now := shopNowUTC()
	_, err = services.CreateJournalTagged(c, in.Date, "Retur "+saleNumber, jlines, "", "", func(tx *sql.Tx, j models.Journal) error {
		if _, e := tx.Exec(`INSERT INTO shop_returns(id,sale_id,idempotency_key,transaction_date,reason,refund_method,amount,cost_amount,journal_id,created_at)
VALUES(?,?,?,?,?,?,?,?,?,?)`, retID, in.SaleID, in.Key, in.Date, in.Reason, in.RefundMethod, refundTotal, costTotal, j.ID, now); e != nil {
			return e
		}
		for i, p := range priced {
			lineID := uuid.NewString()
			if _, e := tx.Exec(`INSERT INTO shop_return_lines(id,return_id,sale_line_id,quantity,net_amount,tax_amount,cost_amount,fifo_layers_json) VALUES(?,?,?,?,?,?,?,'[]')`,
				lineID, retID, p.saleLineID, p.qty, p.net, p.tax, p.cost); e != nil {
				return e
			}
			res, e := tx.Exec(`UPDATE shop_sale_lines SET returned_qty=returned_qty+?,returned_cost=returned_cost+? WHERE id=? AND returned_qty+?<=quantity AND returned_cost+?<=cost_amount`,
				p.qty, p.cost, p.saleLineID, p.qty, p.cost)
			if e != nil {
				return e
			}
			if n, _ := res.RowsAffected(); n != 1 {
				return errors.New("Baris transaksi berubah; ulangi retur")
			}
			if p.itemID == "" {
				continue
			}
			if e := restoreInventoryTx(tx, p.itemID, p.method, p.qty, p.cost, in.Date); e != nil {
				return e
			}
			if _, e := tx.Exec(`INSERT INTO shop_stock_events(id,product_id,inventory_item_id,kind,quantity_delta,cost_delta,journal_id,posting_key,reason,transaction_date,created_at)
VALUES(?,?,?,'RETURN',?,?,?,?,?,?,?)`,
				uuid.NewString(), p.productID, p.itemID, p.qty, p.cost, j.ID, fmt.Sprintf("shop:return:%s:%d", retID, i), saleNumber, in.Date, now); e != nil {
				return e
			}
		}
		return nil
	})
	if err != nil {
		return ShopReturn{}, err
	}
	return shopReturnDetail(c, retID)
}

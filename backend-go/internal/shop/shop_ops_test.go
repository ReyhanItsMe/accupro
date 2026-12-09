package shop

import (
	"database/sql"
	"strings"
	"testing"

	"github.com/google/uuid"
)

// fifoLayerValue returns the quantity and value held in FIFO layers, which must match the item's stock.
func fifoLayerValue(t *testing.T, db *sql.DB, productID string) (int64, int64) {
	t.Helper()
	var layerQty, layerValue int64
	if err := db.QueryRow(`SELECT COALESCE(SUM(l.remaining_qty),0),COALESCE(SUM(l.remaining_qty*l.unit_cost),0) FROM inventory_layers l
JOIN inventory_items i ON i.id=l.item_id JOIN shop_products p ON p.inventory_item_id=i.id WHERE p.id=?`, productID).Scan(&layerQty, &layerValue); err != nil {
		t.Fatal(err)
	}
	return layerQty, layerValue
}

func TestShopShiftExpectedCashAndClose(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Es Teh", 15000, "AVERAGE")
	stockIn(t, s, p.ID, 10, 5000, "2026-08-01")

	if _, err := AddShopCashMovement(s.DB, "IN", 5000, "Tambah modal"); err == nil {
		t.Fatal("cash movement without open shift must be rejected")
	}
	if _, err := OpenShopShift(s.DB, "Kasir 1", 10000, ""); err != nil {
		t.Fatal(err)
	}
	if _, err := OpenShopShift(s.DB, "Kasir 2", 0, ""); err == nil {
		t.Fatal("second open shift must be rejected")
	}
	out := sale(t, s, "2026-08-02", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 1}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 15000}})
	if _, err := AddShopCashMovement(s.DB, "IN", 5000, "Tambah modal"); err != nil {
		t.Fatal(err)
	}
	if _, err := AddShopCashMovement(s.DB, "OUT", 2000, "Beli es batu"); err != nil {
		t.Fatal(err)
	}
	st, open, err := ShopOpenShift(s.DB)
	if err != nil || !open {
		t.Fatalf("open shift missing: %v", err)
	}
	if st.ExpectedCash != 28000 || st.CashSales != 15000 {
		t.Fatalf("expected cash = %d (sales %d), want 28000", st.ExpectedCash, st.CashSales)
	}
	var shiftID string
	if err := s.DB.QueryRow("SELECT shift_id FROM shop_sales WHERE id=?", out.ID).Scan(&shiftID); err != nil || shiftID != st.ID {
		t.Fatalf("sale not attached to open shift: %q %v", shiftID, err)
	}
	closed, err := CloseShopShift(s.DB, 27000, "Selisih satu ribu")
	if err != nil {
		t.Fatal(err)
	}
	if closed.ExpectedCash != 28000 || closed.Difference != -1000 || closed.ClosedAt == "" {
		t.Fatalf("close wrong: %+v", closed)
	}
	if _, err := CloseShopShift(s.DB, 1, ""); err == nil {
		t.Fatal("closing twice must be rejected")
	}
	later := sale(t, s, "2026-08-03", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 1}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 15000}})
	var after *string
	if err := s.DB.QueryRow("SELECT shift_id FROM shop_sales WHERE id=?", later.ID).Scan(&after); err != nil || after != nil {
		t.Fatalf("sale after close must have no shift: %v %v", after, err)
	}
	hist, err := ShopShiftHistory(s.DB, 10)
	if err != nil || len(hist) != 1 {
		t.Fatalf("history: %+v %v", hist, err)
	}
}

func TestShopPartialReturnsRestoreStockOnceAndBalance(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Kopi", 15000, "AVERAGE")
	stockIn(t, s, p.ID, 10, 6000, "2026-08-01")
	out := sale(t, s, "2026-08-02", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 4}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 60000}})
	lineID := out.Lines[0].ID

	ret := func(qty int64, key string) ShopReturn {
		t.Helper()
		r, err := CreateShopReturn(s.DB, ShopReturnInput{Key: key, SaleID: out.ID, Date: "2026-08-03", Reason: "Barang rusak", RefundMethod: "CASH",
			Lines: []ShopReturnLineInput{{SaleLineID: lineID, Quantity: qty}}})
		if err != nil {
			t.Fatal(err)
		}
		return r
	}
	r1 := ret(1, uuid.NewString())
	if r1.Amount != 15000 || r1.Cost != 6000 {
		t.Fatalf("first partial return wrong: %+v", r1)
	}
	r2 := ret(3, uuid.NewString())
	if r2.Amount != 45000 || r2.Cost != 18000 {
		t.Fatalf("last return must take the remainder: %+v", r2)
	}
	if _, err := CreateShopReturn(s.DB, ShopReturnInput{Key: uuid.NewString(), SaleID: out.ID, Date: "2026-08-03", Reason: "Lagi",
		RefundMethod: "CASH", Lines: []ShopReturnLineInput{{SaleLineID: lineID, Quantity: 1}}}); err == nil {
		t.Fatal("returning more than sold must be rejected")
	}
	qty, total := shopStockOf(t, s.DB, p.ID)
	if qty != 10 || total != 60000 {
		t.Fatalf("stock after returns qty=%d total=%d, want 10/60000", qty, total)
	}
	if _, err := VoidShopSale(s.DB, out.ID, "Coba batal", "2026-08-04"); err == nil {
		t.Fatal("sale with returns must not be voidable")
	}
	assertBalanced(t, s)
	if accountNet(t, s, "4101") != 0 {
		t.Fatalf("revenue net = %d after full return, want 0 (sale and return cancel)", accountNet(t, s, "4101"))
	}
	// The only cash left is the stock purchase (60000); the sale and the full refund cancel out.
	if accountNet(t, s, "1101") != -60000 {
		t.Fatalf("cash net = %d, want -60000 (purchase only)", accountNet(t, s, "1101"))
	}
	list, err := ShopReturnsForSale(s.DB, out.ID)
	if err != nil || len(list) != 2 {
		t.Fatalf("returns list: %d %v", len(list), err)
	}
}

func TestShopFIFOReturnRestoresLayersAndInclusivePPN(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Minyak", 11000, "FIFO")
	stockIn(t, s, p.ID, 5, 1000, "2026-08-01")
	stockIn(t, s, p.ID, 5, 3000, "2026-08-02")
	if _, err := SaveShopTaxRule(s.DB, ShopTaxRule{Enabled: true, RateBPS: 1000, Mode: "INCLUSIVE", Effective: "2026-08-01", Source: "uji arithmetika, bukan tarif resmi"}); err != nil {
		t.Fatal(err)
	}
	out := sale(t, s, "2026-08-03", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 6}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 66000}})
	if out.Tax != 6000 || out.Total != 66000 || out.Lines[0].Cost != 8000 {
		t.Fatalf("sale wrong: tax=%d total=%d cost=%d", out.Tax, out.Total, out.Lines[0].Cost)
	}
	r, err := CreateShopReturn(s.DB, ShopReturnInput{Key: uuid.NewString(), SaleID: out.ID, Date: "2026-08-04", Reason: "Salah beli",
		RefundMethod: "TRANSFER", Lines: []ShopReturnLineInput{{SaleLineID: out.Lines[0].ID, Quantity: 6}}})
	if err != nil {
		t.Fatal(err)
	}
	if r.Amount != 66000 || r.Cost != 8000 {
		t.Fatalf("inclusive refund wrong: amount=%d cost=%d", r.Amount, r.Cost)
	}
	if accountNet(t, s, "2201") != 0 {
		t.Fatalf("PPN not reversed: 2201 net = %d", accountNet(t, s, "2201"))
	}
	if accountNet(t, s, "4101") != 0 {
		t.Fatalf("revenue after full return = %d, want 0", accountNet(t, s, "4101"))
	}
	qty, total := shopStockOf(t, s.DB, p.ID)
	if qty != 10 || total != 20000 {
		t.Fatalf("stock qty=%d total=%d, want 10/20000", qty, total)
	}
	layerQty, layerValue := fifoLayerValue(t, s.DB, p.ID)
	if layerQty != 10 || layerValue != total {
		t.Fatalf("FIFO layers qty=%d value=%d do not match stock 10/%d", layerQty, layerValue, total)
	}
	assertBalanced(t, s)
}

func TestShopReturnRejectsCreditAndBadRefundAndRepeatsByKey(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Gula", 15000, "AVERAGE")
	stockIn(t, s, p.ID, 10, 6000, "2026-08-01")
	cu, err := SaveShopCustomer(s.DB, "", "Siti", "", "")
	if err != nil {
		t.Fatal(err)
	}
	credit, err := CreateShopSale(s.DB, "DEV-TEST", ShopSaleInput{Key: uuid.NewString(), Date: "2026-08-02", CustomerID: cu.ID,
		Items: []ShopSaleItemInput{{ProductID: p.ID, Quantity: 1}}, Payments: []ShopPaymentInput{{Method: "CREDIT", Amount: 15000}}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := CreateShopReturn(s.DB, ShopReturnInput{Key: uuid.NewString(), SaleID: credit.ID, Date: "2026-08-03", Reason: "Coba retur",
		RefundMethod: "CASH", Lines: []ShopReturnLineInput{{SaleLineID: credit.Lines[0].ID, Quantity: 1}}}); err == nil || !strings.Contains(err.Error(), "kredit") {
		t.Fatalf("credit sale return must be rejected: %v", err)
	}
	out := sale(t, s, "2026-08-02", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 2}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 30000}})
	if _, err := CreateShopReturn(s.DB, ShopReturnInput{Key: uuid.NewString(), SaleID: out.ID, Date: "2026-08-03", Reason: "Coba",
		RefundMethod: "CREDIT", Lines: []ShopReturnLineInput{{SaleLineID: out.Lines[0].ID, Quantity: 1}}}); err == nil {
		t.Fatal("CREDIT refund method must be rejected")
	}
	key := uuid.NewString()
	in := ShopReturnInput{Key: key, SaleID: out.ID, Date: "2026-08-03", Reason: "Barang rusak", RefundMethod: "CASH",
		Lines: []ShopReturnLineInput{{SaleLineID: out.Lines[0].ID, Quantity: 1}}}
	first, err := CreateShopReturn(s.DB, in)
	if err != nil {
		t.Fatal(err)
	}
	again, err := CreateShopReturn(s.DB, in)
	if err != nil || again.ID != first.ID {
		t.Fatalf("same key must return the original return: %v %+v", err, again)
	}
	qty, _ := shopStockOf(t, s.DB, p.ID)
	// 10 bought, 1 sold on credit, 2 sold for cash, 1 returned: 8 left.
	if qty != 8 {
		t.Fatalf("stock after one return = %d, want 8", qty)
	}
}

func TestShopReportReceivablesAndCustomerRules(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Beras", 20000, "AVERAGE")
	stockIn(t, s, p.ID, 20, 12000, "2026-08-01")
	cu, err := SaveShopCustomer(s.DB, "", "Andi", "0812", "")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := SaveShopCustomer(s.DB, "", "ANDI", "", ""); err == nil {
		t.Fatal("duplicate customer name must be rejected")
	}
	sale(t, s, "2026-08-02", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 1}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 20000}})
	if _, err := CreateShopSale(s.DB, "DEV-TEST", ShopSaleInput{Key: uuid.NewString(), Date: "2026-08-02", CustomerID: cu.ID,
		Items: []ShopSaleItemInput{{ProductID: p.ID, Quantity: 3}}, Payments: []ShopPaymentInput{{Method: "CREDIT", Amount: 60000}}}); err != nil {
		t.Fatal(err)
	}
	items, err := ShopCustomerReceivables(s.DB, cu.ID)
	if err != nil || len(items) != 1 || items[0].Remaining != 60000 {
		t.Fatalf("receivables: %+v %v", items, err)
	}
	if _, err := SaveShopCustomer(s.DB, cu.ID, "Andi Wijaya", "0812", ""); err == nil {
		t.Fatal("renaming a customer with receivables must be rejected")
	}
	if _, err := PayShopReceivable(s.DB, items[0].ID, "CASH", "2026-08-05", "payment:"+uuid.NewString(), 25000); err != nil {
		t.Fatal(err)
	}
	items, _ = ShopCustomerReceivables(s.DB, cu.ID)
	if len(items) != 1 || items[0].Remaining != 35000 {
		t.Fatalf("remaining after payment: %+v", items)
	}
	customers, err := ShopCustomers(s.DB)
	if err != nil || customers[0].Balance != 35000 {
		t.Fatalf("customer balance: %+v %v", customers, err)
	}
	rep, err := ShopSalesReport(s.DB, "2026-08-01", "2026-08-31")
	if err != nil {
		t.Fatal(err)
	}
	if rep.SalesCount != 2 || rep.CreditSales != 60000 || rep.Revenue != 80000 || rep.COGS != 48000 || rep.GrossProfit != 32000 {
		t.Fatalf("report wrong: %+v", rep)
	}
	assertBalanced(t, s)
}

func TestShopCatalogCarriesPacksWholesaleAndPromo(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Sabun", 10000, "AVERAGE")
	if _, err := AddShopBarcode(s.DB, p.ID, "PACK-SABUN-06", 6, 54000); err != nil {
		t.Fatal(err)
	}
	if _, err := SetShopWholesale(s.DB, p.ID, []ShopWholesaleTier{{MinQty: 12, UnitPrice: 8000}}); err != nil {
		t.Fatal(err)
	}
	if _, err := SaveShopPromotion(s.DB, ShopPromotion{ProductID: p.ID, Kind: "AMOUNT", Value: 500, StartsOn: "2020-01-01"}); err != nil {
		t.Fatal(err)
	}
	list, err := ShopProducts(s.DB)
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 1 || len(list[0].Packs) != 1 || list[0].Packs[0].PriceOverride != 54000 || len(list[0].Wholesale) != 1 || list[0].Promo == nil {
		t.Fatalf("catalog missing data: %+v", list)
	}
	if list[0].Barcode != "" {
		t.Fatalf("pack barcode must not be the product barcode: %q", list[0].Barcode)
	}
}

// Renaming is allowed while a customer has no receivable history; a fully paid item leaves the list and the balance.
func TestShopCustomerRenameAllowedWithoutHistoryAndPaidItemLeaves(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Gula", 10000, "AVERAGE")
	stockIn(t, s, p.ID, 10, 6000, "2026-08-01")
	cu, err := SaveShopCustomer(s.DB, "", "Budi", "", "")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := SaveShopCustomer(s.DB, cu.ID, "Budi Santoso", "", ""); err != nil {
		t.Fatalf("rename without history must be allowed: %v", err)
	}
	if _, err := CreateShopSale(s.DB, "DEV-TEST", ShopSaleInput{Key: uuid.NewString(), Date: "2026-08-02", CustomerID: cu.ID,
		Items: []ShopSaleItemInput{{ProductID: p.ID, Quantity: 2}}, Payments: []ShopPaymentInput{{Method: "CREDIT", Amount: 20000}}}); err != nil {
		t.Fatal(err)
	}
	items, err := ShopCustomerReceivables(s.DB, cu.ID)
	if err != nil || len(items) != 1 {
		t.Fatalf("receivables after credit sale: %+v %v", items, err)
	}
	if _, err := PayShopReceivable(s.DB, items[0].ID, "TRANSFER", "2026-08-05", "payment:"+uuid.NewString(), 20000); err != nil {
		t.Fatal(err)
	}
	items, err = ShopCustomerReceivables(s.DB, cu.ID)
	if err != nil || len(items) != 0 {
		t.Fatalf("paid item must leave receivables: %+v %v", items, err)
	}
	customers, err := ShopCustomers(s.DB)
	if err != nil || customers[0].Balance != 0 {
		t.Fatalf("balance after full payment: %+v %v", customers, err)
	}
	assertBalanced(t, s)
}

package shop

import (
	"accupro/backend/internal/db"
	"accupro/backend/internal/services"
	"bytes"
	"database/sql"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func shopStore(t *testing.T) *db.Store {
	t.Helper()
	s, err := db.New(t.TempDir(), bytes.Repeat([]byte{44}, 32))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { s.Close() })
	return s
}

// accountNet returns debit minus credit for a standard account code across all journals.
func accountNet(t *testing.T, s *db.Store, code string) int64 {
	t.Helper()
	var net sql.NullInt64
	if err := s.DB.QueryRow(`SELECT SUM(e.debit-e.credit) FROM journal_entries e JOIN accounts a ON a.id=e.account_id WHERE a.code=?`, code).Scan(&net); err != nil {
		t.Fatal(err)
	}
	return net.Int64
}

func assertBalanced(t *testing.T, s *db.Store) {
	t.Helper()
	var debit, credit int64
	if err := s.DB.QueryRow("SELECT COALESCE(SUM(debit),0),COALESCE(SUM(credit),0) FROM journal_entries").Scan(&debit, &credit); err != nil {
		t.Fatal(err)
	}
	if debit != credit {
		t.Fatalf("journals unbalanced: debit=%d credit=%d", debit, credit)
	}
}

func newShopProduct(t *testing.T, s *db.Store, name string, price int64, method string) ShopProduct {
	t.Helper()
	p, err := SaveShopProduct(s.DB, ShopProductInput{Name: name, Price: price, TracksStock: true, Method: method})
	if err != nil {
		t.Fatal(err)
	}
	return p
}

func stockIn(t *testing.T, s *db.Store, productID string, qty, cost int64, date string) {
	t.Helper()
	if _, err := PostShopStockIn(s.DB, productID, qty, cost, date, "CASH", "shop-in-"+uuid.NewString()); err != nil {
		t.Fatal(err)
	}
}

func sale(t *testing.T, s *db.Store, date string, items []ShopSaleItemInput, discount int64, payments []ShopPaymentInput) ShopSale {
	t.Helper()
	out, err := CreateShopSale(s.DB, "DEV-TEST", ShopSaleInput{Key: uuid.NewString(), Date: date, Items: items, Discount: discount, Payments: payments})
	if err != nil {
		t.Fatalf("sale failed: %v", err)
	}
	return out
}

func TestShopCashSaleAverageCostPostsBalancedJournalAndStock(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Kopi", 15000, "AVERAGE")
	stockIn(t, s, p.ID, 10, 6000, "2026-08-01")
	before := accountNet(t, s, "1101")

	out := sale(t, s, "2026-08-02", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 2}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 40000}})
	if out.Total != 30000 || out.Change != 10000 || out.Paid != 30000 {
		t.Fatalf("totals wrong: %+v", out)
	}
	if !strings.HasPrefix(out.Number, "TRX-20260802-") {
		t.Fatalf("number %s", out.Number)
	}
	if out.Lines[0].Cost != 12000 {
		t.Fatalf("average cost for 2 units = %d, want 12000", out.Lines[0].Cost)
	}
	assertBalanced(t, s)
	if got := accountNet(t, s, "1101") - before; got != 30000 {
		t.Fatalf("cash moved by %d, want 30000 (change already returned)", got)
	}
	if got := accountNet(t, s, "4101"); got != -30000 {
		t.Fatalf("revenue net %d, want credit 30000", got)
	}
	if got := accountNet(t, s, "5107"); got != 12000 {
		t.Fatalf("COGS %d, want 12000", got)
	}
	items, err := ShopProducts(s.DB)
	if err != nil {
		t.Fatal(err)
	}
	if items[0].Stock != 8 {
		t.Fatalf("stock %d, want 8", items[0].Stock)
	}
}

func TestShopSaleIsIdempotentAndDoesNotPostTwice(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Teh", 5000, "AVERAGE")
	stockIn(t, s, p.ID, 5, 10000, "2026-08-01")
	key := uuid.NewString()
	in := ShopSaleInput{Key: key, Date: "2026-08-02", Items: []ShopSaleItemInput{{ProductID: p.ID, Quantity: 1}}, Payments: []ShopPaymentInput{{Method: "TRANSFER", Amount: 5000}}}
	first, err := CreateShopSale(s.DB, "DEV-TEST", in)
	if err != nil {
		t.Fatal(err)
	}
	second, err := CreateShopSale(s.DB, "DEV-TEST", in)
	if err != nil {
		t.Fatal(err)
	}
	if first.ID != second.ID {
		t.Fatalf("retry created a second sale: %s vs %s", first.ID, second.ID)
	}
	var sales, journals int
	s.DB.QueryRow("SELECT count(*) FROM shop_sales").Scan(&sales)
	s.DB.QueryRow("SELECT count(*) FROM journals WHERE description LIKE 'Penjualan kasir%'").Scan(&journals)
	if sales != 1 || journals != 1 {
		t.Fatalf("sales=%d journals=%d, want 1 and 1", sales, journals)
	}
	items, _ := ShopProducts(s.DB)
	if items[0].Stock != 4 {
		t.Fatalf("stock %d after retry, want 4", items[0].Stock)
	}
}

func TestShopInsufficientStockRollsBackEverything(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Gula", 14000, "FIFO")
	stockIn(t, s, p.ID, 2, 20000, "2026-08-01")
	var journalsBefore int
	s.DB.QueryRow("SELECT count(*) FROM journals").Scan(&journalsBefore)
	_, err := CreateShopSale(s.DB, "DEV-TEST", ShopSaleInput{Key: uuid.NewString(), Date: "2026-08-02", Items: []ShopSaleItemInput{{ProductID: p.ID, Quantity: 3}}, Payments: []ShopPaymentInput{{Method: "CASH", Amount: 50000}}})
	if err == nil || !strings.Contains(err.Error(), "tidak cukup") {
		t.Fatalf("oversold: %v", err)
	}
	var sales, journals int
	s.DB.QueryRow("SELECT count(*) FROM shop_sales").Scan(&sales)
	s.DB.QueryRow("SELECT count(*) FROM journals").Scan(&journals)
	if sales != 0 || journals != journalsBefore {
		t.Fatalf("partial write: sales=%d journals=%d", sales, journals)
	}
	items, _ := ShopProducts(s.DB)
	if items[0].Stock != 2 {
		t.Fatalf("stock changed to %d", items[0].Stock)
	}
}

func TestShopFIFOSaleAndVoidRestoreLayersExactly(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Beras", 12000, "FIFO")
	stockIn(t, s, p.ID, 2, 100, "2026-08-01")
	stockIn(t, s, p.ID, 2, 200, "2026-08-02")
	out := sale(t, s, "2026-08-03", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 3}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 36000}})
	if out.Lines[0].Cost != 400 {
		t.Fatalf("FIFO cost %d, want 400 (2x100 + 1x200)", out.Lines[0].Cost)
	}
	assertBalanced(t, s)

	voided, err := VoidShopSale(s.DB, out.ID, "Salah input barang", "2026-08-03")
	if err != nil {
		t.Fatal(err)
	}
	if voided.Status != "VOID" || voided.VoidJournalID == "" {
		t.Fatalf("void state %+v", voided)
	}
	assertBalanced(t, s)
	var remaining []int64
	rows, _ := s.DB.Query("SELECT remaining_qty FROM inventory_layers WHERE item_id=? ORDER BY purchased_at,id", p.InventoryItemID)
	for rows.Next() {
		var r int64
		rows.Scan(&r)
		remaining = append(remaining, r)
	}
	rows.Close()
	if len(remaining) != 2 || remaining[0] != 2 || remaining[1] != 2 {
		t.Fatalf("layers after void %v, want [2 2]", remaining)
	}
	items, _ := ShopProducts(s.DB)
	if items[0].Stock != 4 {
		t.Fatalf("stock after void %d, want 4", items[0].Stock)
	}
	// Purchases were paid in cash (600 out), the sale's cash came back in and out again, and revenue is reversed.
	if accountNet(t, s, "4101") != 0 || accountNet(t, s, "1101") != -600 {
		t.Fatalf("revenue %d / cash %d after void", accountNet(t, s, "4101"), accountNet(t, s, "1101"))
	}
	if _, err = VoidShopSale(s.DB, out.ID, "Dua kali", "2026-08-03"); err == nil {
		t.Fatal("second void accepted")
	}
}

func TestShopDiscountAllocationIsExactAndPaymentRulesHold(t *testing.T) {
	s := shopStore(t)
	a := newShopProduct(t, s, "Roti", 10000, "AVERAGE")
	b := newShopProduct(t, s, "Susu", 5000, "AVERAGE")
	stockIn(t, s, a.ID, 2, 4000, "2026-08-01")
	stockIn(t, s, b.ID, 2, 2000, "2026-08-01")
	jasa, err := SaveShopProduct(s.DB, ShopProductInput{Name: "Jasa", Price: 3000, TracksStock: false})
	if err != nil {
		t.Fatal(err)
	}
	if jasa.StockInTrash || jasa.TracksStock {
		t.Fatalf("service product should not track stock: %+v", jasa)
	}
	// Subtotal 18000, discount 1: floor shares are 0 each, so the single rupiah goes to the largest line.
	out := sale(t, s, "2026-08-04", []ShopSaleItemInput{{ProductID: a.ID, Quantity: 1}, {ProductID: b.ID, Quantity: 1}, {ProductID: jasa.ID, Quantity: 1}}, 1, []ShopPaymentInput{{Method: "DEBIT", Amount: 17999}})
	var sum int64
	for _, l := range out.Lines {
		sum += l.Discount
	}
	if sum != 1 || out.Total != 17999 || out.Lines[0].Net != 9999 {
		t.Fatalf("discount lines sum %d total %d lines %+v", sum, out.Total, out.Lines)
	}
	if _, err := CreateShopSale(s.DB, "DEV-TEST", ShopSaleInput{Key: uuid.NewString(), Date: "2026-08-04", Items: []ShopSaleItemInput{{ProductID: b.ID, Quantity: 1}}, Payments: []ShopPaymentInput{{Method: "TRANSFER", Amount: 4000}}}); err == nil {
		t.Fatal("short payment accepted")
	}
	if _, err := CreateShopSale(s.DB, "DEV-TEST", ShopSaleInput{Key: uuid.NewString(), Date: "2026-08-04", Items: []ShopSaleItemInput{{ProductID: b.ID, Quantity: 1}}, Payments: []ShopPaymentInput{{Method: "TRANSFER", Amount: 9000}}}); err == nil {
		t.Fatal("non-cash overpayment (would need change) accepted")
	}
	if _, err := CreateShopSale(s.DB, "DEV-TEST", ShopSaleInput{Key: uuid.NewString(), Date: "2026-08-04", Items: []ShopSaleItemInput{{ProductID: b.ID, Quantity: 1}}, Discount: 5001, Payments: []ShopPaymentInput{{Method: "CASH", Amount: 1}}}); err == nil {
		t.Fatal("discount above subtotal accepted")
	}
	assertBalanced(t, s)
}

func TestShopSaleJournalPostingsAreRejectedFromTrash(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Minyak", 20000, "AVERAGE")
	stockIn(t, s, p.ID, 3, 30000, "2026-08-01")
	out := sale(t, s, "2026-08-02", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 1}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 20000}})
	if _, err := services.MoveToTrash(s.DB, "journal", out.JournalID); err == nil || !strings.Contains(err.Error(), "Batalkan transaksi") {
		t.Fatalf("sale journal moved to trash: %v", err)
	}
	if _, err := services.MoveToTrash(s.DB, "inventory_item", p.InventoryItemID); err == nil || !strings.Contains(err.Error(), "arsipkan") {
		t.Fatalf("stock of a cashier product moved to trash: %v", err)
	}
}

func TestShopProductValidationAndBarcodes(t *testing.T) {
	s := shopStore(t)
	if _, err := SaveShopProduct(s.DB, ShopProductInput{Name: "", Price: 1}); err == nil {
		t.Fatal("empty name accepted")
	}
	if _, err := SaveShopProduct(s.DB, ShopProductInput{Name: "X", Price: 0}); err == nil {
		t.Fatal("zero price accepted")
	}
	if _, err := SaveShopProduct(s.DB, ShopProductInput{Name: "A", Price: 1000, Barcode: "8991234567890"}); err != nil {
		t.Fatal(err)
	}
	if _, err := SaveShopProduct(s.DB, ShopProductInput{Name: "B", Price: 1000, Barcode: "8991234567890"}); err == nil || !strings.Contains(err.Error(), "Barcode sudah dipakai") {
		t.Fatalf("duplicate barcode: %v", err)
	}
}

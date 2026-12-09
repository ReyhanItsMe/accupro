package shop

import (
	"database/sql"
	"strings"
	"testing"

	"github.com/google/uuid"
)

// shopStockOf returns the quantity and value of the inventory item behind a cashier product.
func shopStockOf(t *testing.T, db *sql.DB, productID string) (int64, int64) {
	t.Helper()
	var qty, total int64
	if err := db.QueryRow(`SELECT i.quantity,i.total_cost FROM inventory_items i JOIN shop_products p ON p.inventory_item_id=i.id WHERE p.id=?`, productID).Scan(&qty, &total); err != nil {
		t.Fatal(err)
	}
	return qty, total
}

func TestShopPackBarcodeSellsBaseUnitsAtOverridePrice(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Teh", 15000, "AVERAGE")
	stockIn(t, s, p.ID, 10, 6000, "2026-08-01")
	if _, err := AddShopBarcode(s.DB, p.ID, "PACK-6-00001", 6, 60000); err != nil {
		t.Fatal(err)
	}
	out, err := CreateShopSale(s.DB, "DEV-TEST", ShopSaleInput{Key: uuid.NewString(), Date: "2026-08-02",
		Items: []ShopSaleItemInput{{Barcode: "PACK-6-00001", Quantity: 1}}, Payments: []ShopPaymentInput{{Method: "CASH", Amount: 60000}}})
	if err != nil {
		t.Fatal(err)
	}
	if out.Total != 60000 || len(out.Lines) != 1 {
		t.Fatalf("total/lines wrong: %+v", out)
	}
	l := out.Lines[0]
	if l.Quantity != 6 || l.UnitPrice != 10000 || l.PriceSource != "OVERRIDE" {
		t.Fatalf("pack line wrong: %+v", l)
	}
	qty, _ := shopStockOf(t, s.DB, p.ID)
	if qty != 4 {
		t.Fatalf("stock after pack sale = %d, want 4", qty)
	}
	assertBalanced(t, s)
}

func TestShopBarcodeSurvivesProductEdit(t *testing.T) {
	s := shopStore(t)
	p, err := SaveShopProduct(s.DB, ShopProductInput{Name: "Sabun", Price: 5000, Barcode: "PLAIN-0001", TracksStock: true, Method: "AVERAGE"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := AddShopBarcode(s.DB, p.ID, "PACK-12-00002", 12, 48000); err != nil {
		t.Fatal(err)
	}
	if _, err := SaveShopProduct(s.DB, ShopProductInput{ID: p.ID, Name: "Sabun Mandi", Price: 5000, Barcode: "PLAIN-0001", TracksStock: true, Method: "AVERAGE"}); err != nil {
		t.Fatal(err)
	}
	bs, err := ShopProductBarcodes(s.DB, p.ID)
	if err != nil {
		t.Fatal(err)
	}
	var pack, plain bool
	for _, b := range bs {
		if b.Barcode == "PACK-12-00002" && b.Multiplier == 12 && b.PriceOverride == 48000 {
			pack = true
		}
		if b.Barcode == "PLAIN-0001" && b.Multiplier == 1 {
			plain = true
		}
	}
	if !pack || !plain {
		t.Fatalf("barcodes lost after edit: %+v", bs)
	}
	// A pack barcode alone must not become the product's displayed barcode.
	if _, err := SaveShopProduct(s.DB, ShopProductInput{ID: p.ID, Name: "Sabun Mandi", Price: 5000, TracksStock: true, Method: "AVERAGE"}); err != nil {
		t.Fatal(err)
	}
	got, err := shopProductByID(s.DB, p.ID)
	if err != nil {
		t.Fatal(err)
	}
	if got.Barcode != "" {
		t.Fatalf("pack barcode shown as product barcode: %q", got.Barcode)
	}
}

func TestShopPackOverrideMustDivideEvenly(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Beras", 20000, "AVERAGE")
	if _, err := AddShopBarcode(s.DB, p.ID, "PACK-BAD-0003", 6, 10001); err == nil {
		t.Fatal("expected uneven override to be rejected")
	}
	if _, err := AddShopBarcode(s.DB, p.ID, "abc", 2, 0); err == nil {
		t.Fatal("expected short barcode to be rejected")
	}
}

func TestShopWholesaleTiersAndPromotionPriority(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Gula", 15000, "AVERAGE")
	stockIn(t, s, p.ID, 100, 8000, "2026-08-01")
	if _, err := SetShopWholesale(s.DB, p.ID, []ShopWholesaleTier{{MinQty: 5, UnitPrice: 12000}, {MinQty: 10, UnitPrice: 11000}}); err != nil {
		t.Fatal(err)
	}
	if _, err := SetShopWholesale(s.DB, p.ID, []ShopWholesaleTier{{5, 12000}, {10, 11000}, {20, 10000}, {30, 9000}}); err == nil {
		t.Fatal("four tiers must be rejected")
	}
	if _, err := SetShopWholesale(s.DB, p.ID, []ShopWholesaleTier{{5, 15000}}); err == nil {
		t.Fatal("tier price not below normal price must be rejected")
	}
	out := sale(t, s, "2026-08-02", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 5}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 60000}})
	if out.Total != 60000 || out.Lines[0].PriceSource != "WHOLESALE" {
		t.Fatalf("wholesale tier wrong: %+v", out.Lines[0])
	}
	out = sale(t, s, "2026-08-02", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 10}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 110000}})
	if out.Total != 110000 {
		t.Fatalf("top tier total = %d", out.Total)
	}

	if _, err := SaveShopPromotion(s.DB, ShopPromotion{ProductID: p.ID, Kind: "PERCENT", Value: 1000, StartsOn: "2026-08-01"}); err != nil {
		t.Fatal(err)
	}
	if _, err := SaveShopPromotion(s.DB, ShopPromotion{ProductID: p.ID, Kind: "AMOUNT", Value: 500, StartsOn: "2026-08-15"}); err == nil {
		t.Fatal("overlapping promotion must be rejected")
	}
	// Promo wins over wholesale: 10 units at 10% off normal price = 13500 each, not the 11000 tier.
	out = sale(t, s, "2026-08-02", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 10}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 135000}})
	if out.Total != 135000 || out.Lines[0].PriceSource != "PROMOTION" || out.Lines[0].UnitPrice != 13500 {
		t.Fatalf("promotion should win over wholesale: %+v", out.Lines[0])
	}
	assertBalanced(t, s)
}

func TestShopSameProductTwoLinesConsumesFIFOOnce(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Minyak", 15000, "FIFO")
	stockIn(t, s, p.ID, 5, 1000, "2026-08-01")
	stockIn(t, s, p.ID, 5, 3000, "2026-08-02")
	if _, err := AddShopBarcode(s.DB, p.ID, "PLAIN-OIL-01", 1, 0); err != nil {
		t.Fatal(err)
	}
	if _, err := AddShopBarcode(s.DB, p.ID, "PACK-OIL-002", 2, 0); err != nil {
		t.Fatal(err)
	}
	// 3 units by product plus 2 packs of 2 = 7 base units. FIFO: 5 at 1000 + 2 at 3000 = 11000.
	out, err := CreateShopSale(s.DB, "DEV-TEST", ShopSaleInput{Key: uuid.NewString(), Date: "2026-08-03",
		Items:    []ShopSaleItemInput{{ProductID: p.ID, Quantity: 3}, {Barcode: "PACK-OIL-002", Quantity: 2}},
		Payments: []ShopPaymentInput{{Method: "CASH", Amount: 105000}}})
	if err != nil {
		t.Fatal(err)
	}
	var cost int64
	for _, l := range out.Lines {
		cost += l.Cost
	}
	if cost != 11000 || len(out.Lines) != 2 || out.Lines[0].Cost != 3000 || out.Lines[1].Cost != 8000 {
		t.Fatalf("FIFO cost wrong: lines=%+v total=%d", out.Lines, cost)
	}
	qty, total := shopStockOf(t, s.DB, p.ID)
	if qty != 3 || total != 9000 {
		t.Fatalf("stock after sale qty=%d total=%d, want 3/9000", qty, total)
	}
	assertBalanced(t, s)

	if _, err := VoidShopSale(s.DB, out.ID, "Salah input stok", "2026-08-04"); err != nil {
		t.Fatal(err)
	}
	qty, total = shopStockOf(t, s.DB, p.ID)
	if qty != 10 || total != 20000 {
		t.Fatalf("stock after void qty=%d total=%d, want 10/20000", qty, total)
	}
	var layerSum int64
	if err := s.DB.QueryRow(`SELECT COALESCE(SUM(remaining_qty),0) FROM inventory_layers l JOIN inventory_items i ON i.id=l.item_id JOIN shop_products p ON p.inventory_item_id=i.id WHERE p.id=?`, p.ID).Scan(&layerSum); err != nil {
		t.Fatal(err)
	}
	if layerSum != 10 {
		t.Fatalf("FIFO layers after void sum to %d, want 10", layerSum)
	}
	assertBalanced(t, s)
}

func TestShopCreditSaleWritesReceivableAndVoidRemovesIt(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Kopi", 15000, "AVERAGE")
	stockIn(t, s, p.ID, 10, 6000, "2026-08-01")
	cu, err := SaveShopCustomer(s.DB, "", "Budi", "0812", "")
	if err != nil {
		t.Fatal(err)
	}
	items := []ShopSaleItemInput{{ProductID: p.ID, Quantity: 2}}
	if _, err := CreateShopSale(s.DB, "DEV-TEST", ShopSaleInput{Key: uuid.NewString(), Date: "2026-08-02", Items: items, Payments: []ShopPaymentInput{{Method: "CREDIT", Amount: 30000}}}); err == nil {
		t.Fatal("credit sale without customer must be rejected")
	}
	out, err := CreateShopSale(s.DB, "DEV-TEST", ShopSaleInput{Key: uuid.NewString(), Date: "2026-08-02", CustomerID: cu.ID, Items: items, Payments: []ShopPaymentInput{{Method: "CREDIT", Amount: 30000}}})
	if err != nil {
		t.Fatal(err)
	}
	if out.Paid != 30000 || out.Change != 0 {
		t.Fatalf("credit totals wrong: %+v", out)
	}
	var n int
	var amount int64
	if err := s.DB.QueryRow("SELECT count(*),COALESCE(SUM(amount),0) FROM open_items WHERE kind='AR' AND origin_journal_id=?", out.JournalID).Scan(&n, &amount); err != nil {
		t.Fatal(err)
	}
	if n != 1 || amount != 30000 {
		t.Fatalf("receivable rows=%d amount=%d", n, amount)
	}
	if accountNet(t, s, "1201") != 30000 {
		t.Fatalf("1201 net = %d", accountNet(t, s, "1201"))
	}
	assertBalanced(t, s)
	customers, err := ShopCustomers(s.DB)
	if err != nil {
		t.Fatal(err)
	}
	if len(customers) != 1 || customers[0].Balance != 30000 {
		t.Fatalf("customer balance wrong: %+v", customers)
	}

	if _, err := VoidShopSale(s.DB, out.ID, "Pelanggan batal beli", "2026-08-03"); err != nil {
		t.Fatal(err)
	}
	if err := s.DB.QueryRow("SELECT count(*) FROM open_items WHERE origin_journal_id=?", out.JournalID).Scan(&n); err != nil || n != 0 {
		t.Fatalf("receivable not removed on void: n=%d err=%v", n, err)
	}
	if accountNet(t, s, "1201") != 0 {
		t.Fatalf("1201 after void = %d", accountNet(t, s, "1201"))
	}
	assertBalanced(t, s)
}

func TestShopPPNOffByDefaultAndInclusiveRuleFromDate(t *testing.T) {
	s := shopStore(t)
	p := newShopProduct(t, s, "Snack", 11100, "AVERAGE")
	stockIn(t, s, p.ID, 5, 5000, "2026-07-01")
	out := sale(t, s, "2026-08-01", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 1}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 11100}})
	if out.Tax != 0 || out.Total != 11100 || accountNet(t, s, "2201") != 0 {
		t.Fatalf("PPN must be off by default: %+v", out)
	}
	if _, err := SaveShopTaxRule(s.DB, ShopTaxRule{Enabled: true, RateBPS: 1100, Mode: "INCLUSIVE", Effective: "2026-08-01"}); err == nil {
		t.Fatal("enabling PPN without a source must be rejected")
	}
	// Test-only rate: the value is for checking the arithmetic, not a statement of the current tax law.
	if _, err := SaveShopTaxRule(s.DB, ShopTaxRule{Enabled: true, RateBPS: 1100, Mode: "INCLUSIVE", Effective: "2026-08-01", Source: "uji arithmetika, bukan tarif resmi"}); err != nil {
		t.Fatal(err)
	}
	out = sale(t, s, "2026-08-02", []ShopSaleItemInput{{ProductID: p.ID, Quantity: 1}}, 0, []ShopPaymentInput{{Method: "CASH", Amount: 11100}})
	if out.Tax != 1100 || out.Total != 11100 {
		t.Fatalf("inclusive tax wrong: tax=%d total=%d", out.Tax, out.Total)
	}
	if accountNet(t, s, "2201") != -1100 {
		t.Fatalf("2201 net = %d", accountNet(t, s, "2201"))
	}
	assertBalanced(t, s)
}

func TestShopSettingsCategoriesAndHeldCartLimits(t *testing.T) {
	s := shopStore(t)
	if _, err := SaveShopSettings(s.DB, ShopSettings{ReceiptWidth: 40, ScanFeedback: true}); err == nil {
		t.Fatal("receipt width 40 must be rejected")
	}
	if got, err := SaveShopSettings(s.DB, ShopSettings{ReceiptWidth: 48, ScanFeedback: true, RequireShift: true}); err != nil || got.ReceiptWidth != 48 {
		t.Fatalf("save settings: %+v %v", got, err)
	}
	if got, _ := ShopSettingsGet(s.DB); !got.RequireShift || got.ReceiptWidth != 48 {
		t.Fatalf("settings not read back: %+v", got)
	}

	cat, err := SaveShopCategory(s.DB, "", "Minuman")
	if err != nil {
		t.Fatal(err)
	}
	p := newShopProduct(t, s, "Jus", 9000, "AVERAGE")
	if err := SetShopProductCategory(s.DB, p.ID, cat.ID); err != nil {
		t.Fatal(err)
	}
	if err := DeleteShopCategory(s.DB, cat.ID); err == nil {
		t.Fatal("category in use must not be deleted")
	}
	if err := SetShopProductCategory(s.DB, p.ID, ""); err != nil {
		t.Fatal(err)
	}
	if err := DeleteShopCategory(s.DB, cat.ID); err != nil {
		t.Fatal(err)
	}

	for i := 0; i < shopMaxHeldCarts; i++ {
		if _, err := SaveShopHeldCart(s.DB, "", "meja", "", `{"items":[]}`); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := SaveShopHeldCart(s.DB, "", "meja", "", `{"items":[]}`); err == nil || !strings.Contains(err.Error(), "penuh") {
		t.Fatalf("held cart limit not enforced: %v", err)
	}
	if _, err := SaveShopHeldCart(s.DB, "", "meja", "", `not json`); err == nil {
		t.Fatal("invalid held cart payload must be rejected")
	}
}

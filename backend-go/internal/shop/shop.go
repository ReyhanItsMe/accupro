package shop

import (
	"accupro/backend/internal/db"
	"accupro/backend/internal/models"
	"accupro/backend/internal/services"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
)

// Kasir toko: produk, stok masuk, penjualan tunai/non-tunai, dan pembatalan.
// Aturan utama: semua tulisan berjalan dalam satu transaksi; HPP dihitung dari persediaan yang sama
// dengan modul Stok; harga selalu diambil dari database, bukan dari layar.

const shopMaxItems = 50
const shopMaxSaleLines = 100

var shopPaymentCodes = map[string]string{"CASH": "1101", "TRANSFER": "1102", "QRIS": "1102", "DEBIT": "1102", "CREDIT": "1201"}

type ShopProduct struct {
	ID              string              `json:"id"`
	SKU             string              `json:"sku"`
	Name            string              `json:"name"`
	Unit            string              `json:"unit"`
	Price           int64               `json:"price"`
	TracksStock     bool                `json:"tracks_stock"`
	InventoryItemID string              `json:"inventory_item_id"`
	Method          string              `json:"method"`
	Stock           int64               `json:"stock"`
	Barcode         string              `json:"barcode"`
	IsActive        bool                `json:"is_active"`
	StockInTrash    bool                `json:"stock_in_trash"`
	CategoryID      string              `json:"category_id"`
	Packs           []ShopBarcode       `json:"packs"`
	Wholesale       []ShopWholesaleTier `json:"wholesale"`
	Promo           *ShopPromotion      `json:"promo"`
}

type ShopProductInput struct {
	ID          string `json:"id"`
	SKU         string `json:"sku"`
	Name        string `json:"name"`
	Unit        string `json:"unit"`
	Price       int64  `json:"price"`
	Barcode     string `json:"barcode"`
	TracksStock bool   `json:"tracks_stock"`
	Method      string `json:"method"`
	IsActive    *bool  `json:"is_active"`
}

type ShopSaleItemInput struct {
	ProductID string `json:"product_id"`
	Barcode   string `json:"barcode"`
	Quantity  int64  `json:"quantity"`
}

type ShopPaymentInput struct {
	Method string `json:"method"`
	Amount int64  `json:"amount"`
}

type ShopSaleInput struct {
	Key        string              `json:"idempotency_key"`
	Date       string              `json:"transaction_date"`
	Items      []ShopSaleItemInput `json:"items"`
	Discount   int64               `json:"discount"`
	Payments   []ShopPaymentInput  `json:"payments"`
	Note       string              `json:"note"`
	CustomerID string              `json:"customer_id"`
}

type ShopSaleLine struct {
	ID          string `json:"id"`
	ProductID   string `json:"product_id"`
	ProductName string `json:"product_name"`
	SKU         string `json:"sku"`
	Unit        string `json:"unit"`
	Quantity    int64  `json:"quantity"`
	ReturnedQty int64  `json:"returned_qty"`
	UnitPrice   int64  `json:"unit_price"`
	PriceSource string `json:"price_source"`
	Discount    int64  `json:"discount"`
	Tax         int64  `json:"tax"`
	Net         int64  `json:"net"`
	Cost        int64  `json:"cost"`
}

type ShopSalePayment struct {
	Method string `json:"method"`
	Amount int64  `json:"amount"`
}

type ShopSale struct {
	ID            string            `json:"id"`
	Number        string            `json:"number"`
	Date          string            `json:"transaction_date"`
	CreatedAt     string            `json:"created_at"`
	Status        string            `json:"status"`
	Subtotal      int64             `json:"subtotal"`
	Discount      int64             `json:"discount"`
	Tax           int64             `json:"tax"`
	Total         int64             `json:"total"`
	Paid          int64             `json:"paid"`
	Change        int64             `json:"change"`
	Note          string            `json:"note"`
	VoidReason    string            `json:"void_reason"`
	JournalID     string            `json:"journal_id"`
	VoidJournalID string            `json:"void_journal_id"`
	CustomerID    string            `json:"customer_id"`
	CustomerName  string            `json:"customer_name"`
	ShiftID       string            `json:"shift_id"`
	Lines         []ShopSaleLine    `json:"lines"`
	Payments      []ShopSalePayment `json:"payments"`
}

func runeCount(s string) int { return len([]rune(s)) }

func boolInt(v bool) int {
	if v {
		return 1
	}
	return 0
}

// shopAccounts returns key -> account id from the recorded cashier account map.
func shopAccounts(q services.SQLRunner) (map[string]string, error) {
	var raw string
	if err := q.QueryRow("SELECT value FROM app_settings WHERE key='shop.accounts.v1'").Scan(&raw); err != nil {
		return nil, errors.New("Akun toko belum disiapkan")
	}
	var mapping map[string]map[string]string
	if err := json.Unmarshal([]byte(raw), &mapping); err != nil {
		return nil, errors.New("Pemetaan akun toko rusak")
	}
	out := map[string]string{}
	for key, entry := range mapping {
		out[key] = entry["id"]
	}
	return out, nil
}

// activeAccountIDByCode resolves a standard account by code. Cashier postings stop if it is missing or inactive.
func activeAccountIDByCode(q services.SQLRunner, code string) (string, error) {
	var id string
	var active int
	if err := q.QueryRow("SELECT id,is_active FROM accounts WHERE code=?", code).Scan(&id, &active); err != nil || active != 1 {
		return "", fmt.Errorf("Akun %s harus ada dan aktif di Bagan Akun", code)
	}
	return id, nil
}

const shopProductSelect = `SELECT p.id,p.sku,p.name,p.unit,p.price,p.tracks_stock,COALESCE(p.inventory_item_id,''),COALESCE(i.method,''),COALESCE(i.quantity,0),
COALESCE((SELECT b.barcode FROM shop_product_barcodes b WHERE b.product_id=p.id AND b.multiplier=1 AND b.price_override IS NULL ORDER BY b.created_at,b.id LIMIT 1),''),p.is_active,
CASE WHEN p.inventory_item_id IS NOT NULL AND EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='inventory_item' AND t.record_id=p.inventory_item_id) THEN 1 ELSE 0 END
FROM shop_products p LEFT JOIN inventory_items i ON i.id=p.inventory_item_id`

func scanShopProduct(scan func(...any) error) (ShopProduct, error) {
	var p ShopProduct
	var tracks, active, inTrash int
	if err := scan(&p.ID, &p.SKU, &p.Name, &p.Unit, &p.Price, &tracks, &p.InventoryItemID, &p.Method, &p.Stock, &p.Barcode, &active, &inTrash); err != nil {
		return ShopProduct{}, err
	}
	p.TracksStock = tracks == 1
	p.IsActive = active == 1
	p.StockInTrash = inTrash == 1
	return p, nil
}

// ShopProducts lists every product, including archived ones, so the Produk tab can restore them.
func ShopProducts(c *sql.DB) ([]ShopProduct, error) {
	rows, err := c.Query(shopProductSelect + " ORDER BY p.is_active DESC,p.name,p.sku")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ShopProduct{}
	for rows.Next() {
		p, err := scanShopProduct(rows.Scan)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	rows.Close()
	if err := enrichShopCatalog(c, out); err != nil {
		return nil, err
	}
	return out, nil
}

func shopProductByID(q services.SQLRunner, id string) (ShopProduct, error) {
	return scanShopProduct(q.QueryRow(shopProductSelect+" WHERE p.id=?", id).Scan)
}

func nextShopSKU(tx *sql.Tx) (string, error) {
	var n int
	if err := tx.QueryRow("SELECT COUNT(*) FROM shop_products").Scan(&n); err != nil {
		return "", err
	}
	for i := n + 1; i <= 9999; i++ {
		sku := fmt.Sprintf("P-%04d", i)
		var exists int
		if err := tx.QueryRow("SELECT count(*) FROM shop_products WHERE sku=?", sku).Scan(&exists); err != nil {
			return "", err
		}
		if exists == 0 {
			return sku, nil
		}
	}
	return "", errors.New("Kode produk otomatis habis; isi kode produk secara manual")
}

// SaveShopProduct creates or edits a product. Stock tracking and the costing method are fixed at creation,
// because they decide how the inventory item is valued.
func SaveShopProduct(c *sql.DB, in ShopProductInput) (ShopProduct, error) {
	name := strings.TrimSpace(in.Name)
	unit := strings.TrimSpace(in.Unit)
	sku := strings.TrimSpace(in.SKU)
	barcode := strings.TrimSpace(in.Barcode)
	if unit == "" {
		unit = "pcs"
	}
	if runeCount(name) < 1 || runeCount(name) > 120 {
		return ShopProduct{}, errors.New("Nama produk wajib diisi (maksimal 120 karakter)")
	}
	if runeCount(unit) > 24 {
		return ShopProduct{}, errors.New("Satuan maksimal 24 karakter")
	}
	if in.Price < 1 || in.Price > services.SafeMax {
		return ShopProduct{}, errors.New("Harga jual harus bilangan bulat lebih dari nol")
	}
	if len(sku) > 32 {
		return ShopProduct{}, errors.New("Kode produk maksimal 32 karakter")
	}
	if barcode != "" && (len(barcode) < 4 || len(barcode) > 128) {
		return ShopProduct{}, errors.New("Barcode harus 4 sampai 128 karakter")
	}
	active := true
	if in.IsActive != nil {
		active = *in.IsActive
	}
	if err := db.EnsureShopAccounts(c); err != nil {
		return ShopProduct{}, err
	}
	accounts, err := shopAccounts(c)
	if err != nil {
		return ShopProduct{}, err
	}
	revenueID, err := activeAccountIDByCode(c, "4101")
	if err != nil {
		return ShopProduct{}, err
	}
	tx, err := c.Begin()
	if err != nil {
		return ShopProduct{}, err
	}
	defer tx.Rollback()
	now := time.Now().UTC().Format(time.RFC3339)

	var id string
	if in.ID == "" {
		method := strings.TrimSpace(in.Method)
		if method == "" {
			method = "AVERAGE"
		}
		if method != "FIFO" && method != "AVERAGE" {
			return ShopProduct{}, errors.New("Cara menghitung HPP harus FIFO atau rata-rata")
		}
		if sku == "" {
			if sku, err = nextShopSKU(tx); err != nil {
				return ShopProduct{}, err
			}
		}
		var dup int
		if err = tx.QueryRow("SELECT count(*) FROM shop_products WHERE sku=?", sku).Scan(&dup); err != nil {
			return ShopProduct{}, err
		}
		if dup > 0 {
			return ShopProduct{}, errors.New("Kode produk sudah dipakai")
		}
		var inventoryID sql.NullString
		if in.TracksStock {
			if err = tx.QueryRow("SELECT count(*) FROM inventory_items WHERE sku=?", sku).Scan(&dup); err != nil {
				return ShopProduct{}, err
			}
			if dup > 0 {
				return ShopProduct{}, errors.New("Kode produk sudah dipakai di persediaan")
			}
			inventoryID = sql.NullString{String: uuid.NewString(), Valid: true}
			if _, err = tx.Exec("INSERT INTO inventory_items(id,sku,name,method,inventory_account_id,cogs_account_id,revenue_account_id) VALUES(?,?,?,?,?,?,?)",
				inventoryID.String, sku, name, method, accounts["inventory"], accounts["cogs"], revenueID); err != nil {
				return ShopProduct{}, err
			}
		}
		id = uuid.NewString()
		if _, err = tx.Exec("INSERT INTO shop_products(id,inventory_item_id,sku,name,unit,price,tracks_stock,is_active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
			id, inventoryID, sku, name, unit, in.Price, boolInt(in.TracksStock), boolInt(active), now, now); err != nil {
			return ShopProduct{}, err
		}
	} else {
		id = in.ID
		var tracks int
		var inventoryID sql.NullString
		var oldSKU string
		if err = tx.QueryRow("SELECT sku,tracks_stock,inventory_item_id FROM shop_products WHERE id=?", id).Scan(&oldSKU, &tracks, &inventoryID); err != nil {
			return ShopProduct{}, errors.New("Produk tidak ditemukan")
		}
		if sku == "" {
			sku = oldSKU
		}
		if sku != oldSKU {
			var dup int
			if err = tx.QueryRow("SELECT count(*) FROM shop_products WHERE sku=? AND id<>?", sku, id).Scan(&dup); err != nil {
				return ShopProduct{}, err
			}
			if dup > 0 {
				return ShopProduct{}, errors.New("Kode produk sudah dipakai")
			}
			if tracks == 1 {
				if _, err = tx.Exec("UPDATE inventory_items SET sku=? WHERE id=?", sku, inventoryID.String); err != nil {
					return ShopProduct{}, errors.New("Kode produk sudah dipakai di persediaan")
				}
			}
		}
		if _, err = tx.Exec("UPDATE shop_products SET sku=?,name=?,unit=?,price=?,is_active=?,updated_at=? WHERE id=?", sku, name, unit, in.Price, boolInt(active), now, id); err != nil {
			return ShopProduct{}, err
		}
		if tracks == 1 {
			if _, err = tx.Exec("UPDATE inventory_items SET name=? WHERE id=?", name, inventoryID.String); err != nil {
				return ShopProduct{}, err
			}
		}
	}

	// Only the plain product barcode (multiplier 1, no override) is replaced; pack barcodes are kept.
	if _, err = tx.Exec("DELETE FROM shop_product_barcodes WHERE product_id=? AND multiplier=1 AND price_override IS NULL", id); err != nil {
		return ShopProduct{}, err
	}
	if barcode != "" {
		var dup int
		if err = tx.QueryRow("SELECT count(*) FROM shop_product_barcodes WHERE barcode=?", barcode).Scan(&dup); err != nil {
			return ShopProduct{}, err
		}
		if dup > 0 {
			return ShopProduct{}, errors.New("Barcode sudah dipakai produk lain")
		}
		if _, err = tx.Exec("INSERT INTO shop_product_barcodes(id,product_id,barcode,multiplier,price_override,created_at) VALUES(?,?,?,1,NULL,?)", uuid.NewString(), id, barcode, now); err != nil {
			return ShopProduct{}, err
		}
	}
	if err = tx.Commit(); err != nil {
		return ShopProduct{}, err
	}
	return shopProductByID(c, id)
}

// PostShopStockIn records a cash or bank purchase for a tracked product through the existing inventory posting.
func PostShopStockIn(c *sql.DB, productID string, qty, unitCost int64, date, method, key string) (any, error) {
	var tracks int
	var inventoryID sql.NullString
	if err := c.QueryRow("SELECT tracks_stock,inventory_item_id FROM shop_products WHERE id=?", productID).Scan(&tracks, &inventoryID); err != nil {
		return nil, errors.New("Produk tidak ditemukan")
	}
	if tracks != 1 || !inventoryID.Valid {
		return nil, errors.New("Produk ini tidak melacak stok")
	}
	code, ok := map[string]string{"CASH": "1101", "BANK": "1102"}[method]
	if !ok {
		return nil, errors.New("Pembelian stok harus dibayar tunai atau bank")
	}
	cashID, err := activeAccountIDByCode(c, code)
	if err != nil {
		return nil, err
	}
	return services.PostInventory(c, inventoryID.String, "PURCHASE", date, cashID, key, qty, unitCost)
}

// nextShopSaleNumber returns TRX-YYYYMMDD-NNNN. Numbers are never reused because sales are never deleted.
func nextShopSaleNumber(q services.SQLRunner, date string) (string, error) {
	ymd := strings.ReplaceAll(date, "-", "")
	var n int
	if err := q.QueryRow("SELECT COUNT(*) FROM shop_sales WHERE number LIKE ?", "TRX-"+ymd+"-%").Scan(&n); err != nil {
		return "", err
	}
	if n >= 9999 {
		return "", errors.New("Nomor transaksi untuk tanggal ini sudah habis")
	}
	return fmt.Sprintf("TRX-%s-%04d", ymd, n+1), nil
}

func shopSaleDetail(q services.SQLRunner, id string) (ShopSale, error) {
	var s ShopSale
	err := q.QueryRow(`SELECT s.id,s.number,s.transaction_date,s.created_at,s.status,s.subtotal,s.discount_total,s.tax_total,s.total,s.paid_total,s.change_amount,s.note,s.void_reason,s.journal_id,COALESCE(s.void_journal_id,''),COALESCE(s.customer_id,''),COALESCE(c.name,''),COALESCE(s.shift_id,'')
FROM shop_sales s LEFT JOIN shop_customers c ON c.id=s.customer_id WHERE s.id=?`, id).
		Scan(&s.ID, &s.Number, &s.Date, &s.CreatedAt, &s.Status, &s.Subtotal, &s.Discount, &s.Tax, &s.Total, &s.Paid, &s.Change, &s.Note, &s.VoidReason, &s.JournalID, &s.VoidJournalID, &s.CustomerID, &s.CustomerName, &s.ShiftID)
	if err != nil {
		return ShopSale{}, err
	}
	rows, err := q.Query(`SELECT id,product_id,name_snapshot,sku_snapshot,unit_snapshot,quantity,returned_qty,unit_price,price_source,discount_amount,tax_amount,net_amount,cost_amount
FROM shop_sale_lines WHERE sale_id=? ORDER BY rowid`, id)
	if err != nil {
		return ShopSale{}, err
	}
	s.Lines = []ShopSaleLine{}
	for rows.Next() {
		var l ShopSaleLine
		if err = rows.Scan(&l.ID, &l.ProductID, &l.ProductName, &l.SKU, &l.Unit, &l.Quantity, &l.ReturnedQty, &l.UnitPrice, &l.PriceSource, &l.Discount, &l.Tax, &l.Net, &l.Cost); err != nil {
			rows.Close()
			return ShopSale{}, err
		}
		s.Lines = append(s.Lines, l)
	}
	rows.Close()
	prows, err := q.Query("SELECT method,amount FROM shop_sale_payments WHERE sale_id=? ORDER BY rowid", id)
	if err != nil {
		return ShopSale{}, err
	}
	s.Payments = []ShopSalePayment{}
	for prows.Next() {
		var p ShopSalePayment
		if err = prows.Scan(&p.Method, &p.Amount); err != nil {
			prows.Close()
			return ShopSale{}, err
		}
		s.Payments = append(s.Payments, p)
	}
	prows.Close()
	return s, nil
}

// ShopSales returns the most recent sales with their lines and payments.
func ShopSales(c *sql.DB, limit int) ([]ShopSale, error) {
	if limit < 1 || limit > 200 {
		limit = 50
	}
	rows, err := c.Query("SELECT id FROM shop_sales ORDER BY created_at DESC,id DESC LIMIT ?", limit)
	if err != nil {
		return nil, err
	}
	var ids []string
	for rows.Next() {
		var id string
		if err = rows.Scan(&id); err != nil {
			rows.Close()
			return nil, err
		}
		ids = append(ids, id)
	}
	rows.Close()
	out := []ShopSale{}
	for _, id := range ids {
		s, err := shopSaleDetail(c, id)
		if err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, nil
}

type shopAmount struct {
	account string
	debit   int64
	credit  int64
}

// addJournalSide accumulates debit or credit per account so a sale produces one compact journal.
func addJournalSide(order *[]string, sums map[string]*shopAmount, accountID string, debit, credit int64) {
	key := accountID
	if debit > 0 {
		key += "|D"
	} else {
		key += "|C"
	}
	entry, ok := sums[key]
	if !ok {
		entry = &shopAmount{account: accountID}
		sums[key] = entry
		*order = append(*order, key)
	}
	entry.debit += debit
	entry.credit += credit
}

// CreateShopSale records a cashier sale in one database transaction: journal, stock, FIFO/AVERAGE cost,
// sale lines, payments, PPN, receivable (CREDIT), and stock events. Repeating the same key returns the original sale.
func CreateShopSale(c *sql.DB, device string, in ShopSaleInput) (ShopSale, error) {
	if !services.ValidKey(in.Key) {
		return ShopSale{}, errors.New("Kunci transaksi tidak valid")
	}
	if !services.ValidDate(in.Date) {
		return ShopSale{}, errors.New("Tanggal transaksi tidak valid")
	}
	if in.Note != "" && runeCount(in.Note) > 300 {
		return ShopSale{}, errors.New("Catatan maksimal 300 karakter")
	}
	var existing string
	if err := c.QueryRow("SELECT id FROM shop_sales WHERE idempotency_key=?", in.Key).Scan(&existing); err == nil {
		return shopSaleDetail(c, existing)
	} else if !errors.Is(err, sql.ErrNoRows) {
		return ShopSale{}, err
	}
	if len(in.Items) < 1 || len(in.Items) > shopMaxItems {
		return ShopSale{}, fmt.Errorf("Keranjang harus berisi 1 sampai %d produk", shopMaxItems)
	}
	if err := db.EnsureShopAccounts(c); err != nil {
		return ShopSale{}, err
	}
	accs, err := shopAccounts(c)
	if err != nil {
		return ShopSale{}, err
	}
	revenueID, err := activeAccountIDByCode(c, "4101")
	if err != nil {
		return ShopSale{}, err
	}
	vatID := accs["vat_output"]
	if vatID == "" {
		return ShopSale{}, errors.New("Akun PPN keluaran belum disiapkan")
	}
	if err := services.PeriodClosed(c, in.Date); err != nil {
		return ShopSale{}, err
	}
	settings, err := ShopSettingsGet(c)
	if err != nil {
		return ShopSale{}, err
	}
	var shiftID sql.NullString
	var openShift string
	switch e := c.QueryRow("SELECT id FROM shop_shifts WHERE closed_at IS NULL").Scan(&openShift); {
	case e == nil:
		shiftID = sql.NullString{String: openShift, Valid: true}
	case errors.Is(e, sql.ErrNoRows):
	default:
		return ShopSale{}, e
	}
	if settings.RequireShift && !shiftID.Valid {
		return ShopSale{}, errors.New("Buka shift dahulu sebelum menjual")
	}
	var customerID sql.NullString
	var customerName string
	if in.CustomerID != "" {
		var active int
		if e := c.QueryRow("SELECT name,is_active FROM shop_customers WHERE id=?", in.CustomerID).Scan(&customerName, &active); e != nil || active != 1 {
			return ShopSale{}, errors.New("Pelanggan tidak ditemukan atau nonaktif")
		}
		customerID = sql.NullString{String: in.CustomerID, Valid: true}
	}
	hasCredit := false
	for _, p := range in.Payments {
		if p.Method == "CREDIT" {
			hasCredit = true
		}
	}
	if hasCredit && !customerID.Valid {
		return ShopSale{}, errors.New("Pembayaran kredit butuh pelanggan")
	}

	// Merge repeated items. A barcode line counts base units (packs times multiplier).
	var order []shopItemKey
	qtyByKey := map[shopItemKey]int64{}
	productQty := map[string]int64{}
	refs := map[shopItemKey]shopBarcodeRef{}
	for _, it := range in.Items {
		if it.Quantity < 1 || it.Quantity > services.SafeMax {
			return ShopSale{}, errors.New("Jumlah barang harus bilangan bulat lebih dari nol")
		}
		key := shopItemKey{productID: it.ProductID}
		mult := int64(1)
		if code := strings.TrimSpace(it.Barcode); code != "" {
			ref, e := shopBarcodeLookup(c, code)
			if e != nil {
				return ShopSale{}, e
			}
			key = shopItemKey{productID: ref.productID, barcodeID: ref.id}
			mult = ref.multiplier
			refs[key] = ref
		}
		base, ok := mulSafe(it.Quantity, mult)
		if !ok {
			return ShopSale{}, errors.New("Jumlah barang melampaui batas aman")
		}
		if _, seen := qtyByKey[key]; !seen {
			order = append(order, key)
		}
		qtyByKey[key] += base
		productQty[key.productID] += base
		if qtyByKey[key] > services.SafeMax || productQty[key.productID] > services.SafeMax {
			return ShopSale{}, errors.New("Jumlah barang melampaui batas aman")
		}
	}

	var lines []*shopCartLine
	var subtotal int64
	for _, key := range order {
		p, e := shopProductByID(c, key.productID)
		if e != nil {
			return ShopSale{}, errors.New("Produk tidak ditemukan")
		}
		if !p.IsActive {
			return ShopSale{}, fmt.Errorf("Produk %s sudah diarsipkan", p.Name)
		}
		l := &shopCartLine{productID: key.productID, barcodeID: key.barcodeID, product: p, qty: qtyByKey[key], unitPrice: p.Price, source: "NORMAL"}
		if ref, ok := refs[key]; ok && ref.override.Valid {
			if ref.override.Int64%ref.multiplier != 0 {
				return ShopSale{}, fmt.Errorf("Harga paket %s tidak habis dibagi isi", p.Name)
			}
			l.unitPrice = ref.override.Int64 / ref.multiplier
			l.source = "OVERRIDE"
		}
		promo, hasPromo, e := shopActivePromo(c, key.productID, in.Date)
		if e != nil {
			return ShopSale{}, e
		}
		if hasPromo {
			unit, e := shopPromoUnit(p.Price, promo)
			if e != nil {
				return ShopSale{}, fmt.Errorf("Promo %s: %v", p.Name, e)
			}
			l.unitPrice, l.source = unit, "PROMOTION"
		} else if unit, ok, e := shopWholesaleFor(c, key.productID, productQty[key.productID]); e != nil {
			return ShopSale{}, e
		} else if ok {
			l.unitPrice, l.source = unit, "WHOLESALE"
		}
		gross, ok := mulSafe(l.qty, l.unitPrice)
		if !ok {
			return ShopSale{}, errors.New("Total transaksi melampaui batas aman")
		}
		l.gross = gross
		subtotal += gross
		if subtotal > services.SafeMax {
			return ShopSale{}, errors.New("Total transaksi melampaui batas aman")
		}
		lines = append(lines, l)
	}

	// Stock is priced once per product, across all of its lines in order, so FIFO layers never get used twice.
	byProduct := map[string][]*shopCartLine{}
	var productOrder []string
	for _, l := range lines {
		if !l.product.TracksStock {
			continue
		}
		if _, seen := byProduct[l.productID]; !seen {
			productOrder = append(productOrder, l.productID)
		}
		byProduct[l.productID] = append(byProduct[l.productID], l)
	}
	for _, pid := range productOrder {
		group := byProduct[pid]
		p := group[0].product
		if p.StockInTrash {
			return ShopSale{}, fmt.Errorf("Stok %s ada di Sampah; pulihkan dahulu sebelum menjual", p.Name)
		}
		var item services.InventoryItem
		if e := c.QueryRow(`SELECT i.id,i.sku,i.name,i.method,i.inventory_account_id,i.cogs_account_id,i.revenue_account_id,i.quantity,i.total_cost FROM inventory_items i WHERE i.id=?`, p.InventoryItemID).
			Scan(&item.ID, &item.SKU, &item.Name, &item.Method, &item.InventoryID, &item.COGSID, &item.RevenueID, &item.Quantity, &item.TotalCost); e != nil {
			return ShopSale{}, fmt.Errorf("Stok %s tidak ditemukan", p.Name)
		}
		var total int64
		qtys := make([]int64, len(group))
		for i, l := range group {
			qtys[i] = l.qty
			total += l.qty
		}
		if item.Quantity < total {
			return ShopSale{}, fmt.Errorf("Stok %s tidak cukup (tersisa %d)", p.Name, item.Quantity)
		}
		var last string
		if e := c.QueryRow(services.LastStockDateSQL, item.ID, item.ID).Scan(&last); e != nil {
			return ShopSale{}, e
		}
		if in.Date < last {
			return ShopSale{}, errors.New("Mutasi stok harus mengikuti urutan tanggal; tidak boleh mundur")
		}
		costs, consumed, e := shopPlanConsumption(c, item, qtys)
		if e != nil {
			return ShopSale{}, e
		}
		for i, l := range group {
			l.cost = costs[i]
			l.consumed = consumed[i]
			l.item = item
		}
	}

	// Discount is spread by line value; the rounding remainder goes to the largest line.
	if in.Discount < 0 || in.Discount > subtotal {
		return ShopSale{}, errors.New("Diskon tidak boleh negatif atau melebihi subtotal")
	}
	var allocated int64
	largest := 0
	for i, l := range lines {
		l.discount = shopMulDiv(in.Discount, l.gross, subtotal)
		allocated += l.discount
		if l.gross > lines[largest].gross {
			largest = i
		}
	}
	lines[largest].discount += in.Discount - allocated
	dpp := subtotal - in.Discount
	if dpp < 1 {
		return ShopSale{}, errors.New("Total transaksi harus lebih dari nol")
	}
	for _, l := range lines {
		l.net = l.gross - l.discount
		if l.net < 0 {
			return ShopSale{}, errors.New("Diskon melebihi harga barang")
		}
	}

	// PPN is off unless a dated, enabled rule exists. INCLUSIVE takes tax out of the price; EXCLUSIVE adds it.
	rule, taxOn, err := shopTaxRuleFor(c, in.Date)
	if err != nil {
		return ShopSale{}, err
	}
	payable, revenue, tax := dpp, dpp, int64(0)
	ruleID := sql.NullString{}
	if taxOn {
		ruleID = sql.NullString{String: rule.ID, Valid: true}
		if rule.Mode == "INCLUSIVE" {
			tax = shopMulDiv(dpp, rule.RateBPS, 10000+rule.RateBPS)
			revenue = dpp - tax
		} else {
			tax = shopMulDiv(dpp, rule.RateBPS, 10000)
			payable = dpp + tax
		}
		if payable > services.SafeMax {
			return ShopSale{}, errors.New("Total transaksi melampaui batas aman")
		}
	}
	if tax > 0 {
		var taxAlloc int64
		top := 0
		for i, l := range lines {
			l.tax = shopMulDiv(tax, l.net, dpp)
			taxAlloc += l.tax
			if l.net > lines[top].net {
				top = i
			}
		}
		lines[top].tax += tax - taxAlloc
	}

	// Payments: change comes only from cash. Non-cash amounts must match exactly what is applied.
	var tendered, cashTendered int64
	for _, p := range in.Payments {
		if _, ok := shopPaymentCodes[p.Method]; !ok {
			return ShopSale{}, errors.New("Metode pembayaran tidak dikenal")
		}
		if p.Amount < 1 || p.Amount > services.SafeMax || tendered > services.SafeMax-p.Amount {
			return ShopSale{}, errors.New("Jumlah pembayaran tidak valid")
		}
		tendered += p.Amount
		if p.Method == "CASH" {
			cashTendered += p.Amount
		}
	}
	if tendered < payable {
		return ShopSale{}, fmt.Errorf("Pembayaran kurang Rp%d", payable-tendered)
	}
	change := tendered - payable
	if change > cashTendered {
		return ShopSale{}, errors.New("Kembalian hanya bisa diberikan dari pembayaran tunai")
	}
	applied := map[string]int64{}
	var methodOrder []string
	for _, p := range in.Payments {
		if p.Method == "CASH" {
			continue
		}
		if _, seen := applied[p.Method]; !seen {
			methodOrder = append(methodOrder, p.Method)
		}
		applied[p.Method] += p.Amount
	}
	if cashTendered-change > 0 {
		methodOrder = append([]string{"CASH"}, methodOrder...)
		applied["CASH"] = cashTendered - change
	}
	var appliedSum int64
	for _, m := range methodOrder {
		appliedSum += applied[m]
	}
	if appliedSum != payable {
		return ShopSale{}, errors.New("Rincian pembayaran tidak sama dengan total")
	}

	payAcc := map[string]string{}
	for _, code := range []string{"1101", "1102"} {
		id, e := activeAccountIDByCode(c, code)
		if e != nil {
			return ShopSale{}, e
		}
		payAcc[code] = id
	}
	arID := ""
	if hasCredit {
		arID, err = activeAccountIDByCode(c, "1201")
		if err != nil {
			return ShopSale{}, err
		}
		payAcc["1201"] = arID
	}

	var journalOrder []string
	sums := map[string]*shopAmount{}
	for _, m := range methodOrder {
		addJournalSide(&journalOrder, sums, payAcc[shopPaymentCodes[m]], applied[m], 0)
	}
	addJournalSide(&journalOrder, sums, revenueID, 0, revenue)
	if tax > 0 {
		addJournalSide(&journalOrder, sums, vatID, 0, tax)
	}
	for _, l := range lines {
		if l.cost > 0 {
			addJournalSide(&journalOrder, sums, l.item.COGSID, l.cost, 0)
			addJournalSide(&journalOrder, sums, l.item.InventoryID, 0, l.cost)
		}
	}
	if len(journalOrder) > shopMaxSaleLines {
		return ShopSale{}, errors.New("Transaksi terlalu rumit; pecah menjadi beberapa transaksi")
	}
	var jlines []models.CreateEntry
	for _, key := range journalOrder {
		e := sums[key]
		jlines = append(jlines, models.CreateEntry{AccountID: e.account, Debit: e.debit, Credit: e.credit})
	}

	number, err := nextShopSaleNumber(c, in.Date)
	if err != nil {
		return ShopSale{}, err
	}
	saleID := uuid.NewString()
	createdAt := shopNowUTC()
	_, err = services.CreateJournalTagged(c, in.Date, "Penjualan kasir "+number, jlines, "", "", func(tx *sql.Tx, j models.Journal) error {
		if _, e := tx.Exec(`INSERT INTO shop_sales(id,number,idempotency_key,device_id,created_at,transaction_date,status,customer_id,shift_id,subtotal,discount_total,tax_total,total,paid_total,change_amount,journal_id,note,tax_rule_id)
VALUES(?,?,?,?,?,?,'COMPLETED',?,?,?,?,?,?,?,?,?,?,?)`,
			saleID, number, in.Key, device, createdAt, in.Date, customerID, shiftID, subtotal, in.Discount, tax, payable, payable, change, j.ID, strings.TrimSpace(in.Note), ruleID); e != nil {
			return e
		}
		for i, l := range lines {
			layers := "[]"
			if len(l.consumed) > 0 {
				b, e := json.Marshal(l.consumed)
				if e != nil {
					return e
				}
				layers = string(b)
			}
			var invID sql.NullString
			if l.product.TracksStock {
				invID = sql.NullString{String: l.item.ID, Valid: true}
			}
			if _, e := tx.Exec(`INSERT INTO shop_sale_lines(id,sale_id,product_id,inventory_item_id,name_snapshot,sku_snapshot,unit_snapshot,quantity,unit_price,gross_amount,discount_amount,net_amount,tax_amount,cost_amount,price_source,fifo_layers_json)
VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
				uuid.NewString(), saleID, l.productID, invID, l.product.Name, l.product.SKU, l.product.Unit, l.qty, l.unitPrice, l.gross, l.discount, l.net, l.tax, l.cost, l.source, layers); e != nil {
				return e
			}
			if !l.product.TracksStock {
				continue
			}
			if e := services.ApplyInventoryTx(tx, l.item, "SALE", l.qty, l.cost, 0, l.consumed, in.Date); e != nil {
				return e
			}
			if _, e := tx.Exec(`INSERT INTO shop_stock_events(id,product_id,inventory_item_id,kind,quantity_delta,cost_delta,journal_id,posting_key,reason,transaction_date,created_at)
VALUES(?,?,?,'SALE',?,?,?,?,?,?,?)`,
				uuid.NewString(), l.productID, l.item.ID, -l.qty, -l.cost, j.ID, fmt.Sprintf("shop:sale:%s:%d", saleID, i), number, in.Date, createdAt); e != nil {
				return e
			}
		}
		for _, m := range methodOrder {
			if _, e := tx.Exec("INSERT INTO shop_sale_payments(id,sale_id,method,amount,account_id,reference,created_at) VALUES(?,?,?,?,?,'',?)",
				uuid.NewString(), saleID, m, applied[m], payAcc[shopPaymentCodes[m]], createdAt); e != nil {
				return e
			}
		}
		if applied["CREDIT"] > 0 {
			// The receivable is written in the same transaction as the sale journal, not through CreateOpenItem,
			// which would post a second revenue journal.
			if _, e := tx.Exec(`INSERT INTO open_items(id,kind,party,due_date,amount,account_id,origin_journal_id,posting_key,created_at) VALUES(?,'AR',?,?,?,?,?,?,?)`,
				uuid.NewString(), customerName, in.Date, applied["CREDIT"], arID, j.ID, "item:shop:sale:"+saleID, createdAt); e != nil {
				return e
			}
		}
		return nil
	})
	if err != nil {
		return ShopSale{}, err
	}
	return shopSaleDetail(c, saleID)
}

// VoidShopSale cancels a completed sale. The reversal copies the original journal line by line, so cost
// and revenue return exactly as posted. Stock returns at the original cost; FIFO layers are restored by id.
func VoidShopSale(c *sql.DB, saleID, reason, date string) (ShopSale, error) {
	reason = strings.TrimSpace(reason)
	if runeCount(reason) < 3 || runeCount(reason) > 300 {
		return ShopSale{}, errors.New("Alasan pembatalan wajib diisi (3 sampai 300 karakter)")
	}
	if !services.ValidDate(date) {
		return ShopSale{}, errors.New("Tanggal pembatalan tidak valid")
	}
	var status, number, journalID string
	if err := c.QueryRow("SELECT status,number,journal_id FROM shop_sales WHERE id=?", saleID).Scan(&status, &number, &journalID); err != nil {
		return ShopSale{}, errors.New("Transaksi tidak ditemukan")
	}
	if status != "COMPLETED" {
		return ShopSale{}, errors.New("Transaksi ini sudah dibatalkan")
	}
	if err := services.PeriodClosed(c, date); err != nil {
		return ShopSale{}, err
	}
	var txDate string
	if err := c.QueryRow("SELECT transaction_date FROM shop_sales WHERE id=?", saleID).Scan(&txDate); err != nil {
		return ShopSale{}, err
	}
	if err := services.PeriodClosed(c, txDate); err != nil {
		return ShopSale{}, err
	}
	var closedShift, returned, paidAR int
	if err := c.QueryRow("SELECT count(*) FROM shop_sales s JOIN shop_shifts h ON h.id=s.shift_id WHERE s.id=? AND h.closed_at IS NOT NULL", saleID).Scan(&closedShift); err != nil {
		return ShopSale{}, err
	}
	if closedShift > 0 {
		return ShopSale{}, errors.New("Shift transaksi ini sudah ditutup; pembatalan ditolak")
	}
	if err := c.QueryRow("SELECT count(*) FROM shop_returns WHERE sale_id=?", saleID).Scan(&returned); err != nil {
		return ShopSale{}, err
	}
	if returned > 0 {
		return ShopSale{}, errors.New("Transaksi yang sudah diretur tidak bisa dibatalkan")
	}
	if err := c.QueryRow("SELECT count(*) FROM open_items WHERE origin_journal_id=? AND settled>0", journalID).Scan(&paidAR); err != nil {
		return ShopSale{}, err
	}
	if paidAR > 0 {
		return ShopSale{}, errors.New("Piutang transaksi ini sudah dibayar; batalkan pembayaran piutang dahulu")
	}
	rows, err := c.Query("SELECT account_id,debit,credit FROM journal_entries WHERE journal_id=? ORDER BY rowid", journalID)
	if err != nil {
		return ShopSale{}, err
	}
	var reversed []models.CreateEntry
	for rows.Next() {
		var account string
		var debit, credit int64
		if err = rows.Scan(&account, &debit, &credit); err != nil {
			rows.Close()
			return ShopSale{}, err
		}
		reversed = append(reversed, models.CreateEntry{AccountID: account, Debit: credit, Credit: debit})
	}
	rows.Close()
	if len(reversed) < 2 {
		return ShopSale{}, errors.New("Jurnal penjualan tidak ditemukan")
	}

	type stockRestore struct {
		itemID, method, layers string
		qty, cost              int64
		index                  int
		productID              string
	}
	srows, err := c.Query("SELECT product_id,inventory_item_id,quantity,cost_amount,fifo_layers_json FROM shop_sale_lines WHERE sale_id=? AND inventory_item_id IS NOT NULL ORDER BY rowid", saleID)
	if err != nil {
		return ShopSale{}, err
	}
	var restores []stockRestore
	for srows.Next() {
		var r stockRestore
		if err = srows.Scan(&r.productID, &r.itemID, &r.qty, &r.cost, &r.layers); err != nil {
			srows.Close()
			return ShopSale{}, err
		}
		r.index = len(restores)
		restores = append(restores, r)
	}
	if err = srows.Err(); err != nil {
		srows.Close()
		return ShopSale{}, err
	}
	srows.Close()
	// The connection is single, so methods are read only after the line rows are closed.
	for i := range restores {
		if e := c.QueryRow("SELECT method FROM inventory_items WHERE id=?", restores[i].itemID).Scan(&restores[i].method); e != nil {
			return ShopSale{}, errors.New("Stok produk tidak ditemukan untuk pembatalan")
		}
	}

	_, err = services.CreateJournalTagged(c, date, "Pembatalan penjualan kasir "+number, reversed, "", "", func(tx *sql.Tx, j models.Journal) error {
		createdAt := time.Now().UTC().Format(time.RFC3339Nano)
		for _, r := range restores {
			if r.method == "FIFO" {
				var layers []services.InventoryLayer
				if e := json.Unmarshal([]byte(r.layers), &layers); e != nil {
					return errors.New("Lapisan FIFO penjualan rusak")
				}
				for _, layer := range layers {
					res, e := tx.Exec("UPDATE inventory_layers SET remaining_qty=remaining_qty+? WHERE id=?", layer.Qty, layer.ID)
					if e != nil {
						return e
					}
					if n, _ := res.RowsAffected(); n != 1 {
						return errors.New("Lapisan FIFO asal tidak ditemukan")
					}
				}
			}
			res, e := tx.Exec("UPDATE inventory_items SET quantity=quantity+?,total_cost=total_cost+? WHERE id=?", r.qty, r.cost, r.itemID)
			if e != nil {
				return e
			}
			if n, _ := res.RowsAffected(); n != 1 {
				return errors.New("Stok produk tidak ditemukan untuk pembatalan")
			}
			if _, e = tx.Exec(`INSERT INTO shop_stock_events(id,product_id,inventory_item_id,kind,quantity_delta,cost_delta,journal_id,posting_key,reason,transaction_date,created_at)
VALUES(?,?,?,'VOID',?,?,?,?,?,?,?)`,
				uuid.NewString(), r.productID, r.itemID, r.qty, r.cost, j.ID, fmt.Sprintf("shop:void:%s:%d", saleID, r.index), reason, date, createdAt); e != nil {
				return e
			}
		}
		if _, e := tx.Exec("DELETE FROM open_items WHERE origin_journal_id=?", journalID); e != nil {
			return e
		}
		res, e := tx.Exec("UPDATE shop_sales SET status='VOID',void_journal_id=?,void_reason=? WHERE id=? AND status='COMPLETED'", j.ID, reason, saleID)
		if e != nil {
			return e
		}
		if n, _ := res.RowsAffected(); n != 1 {
			return errors.New("Transaksi sudah dibatalkan")
		}
		return nil
	})
	if err != nil {
		return ShopSale{}, err
	}
	return shopSaleDetail(c, saleID)
}

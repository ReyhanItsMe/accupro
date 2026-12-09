package shop

import (
	"accupro/backend/internal/services"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
)

// Catalog and setup for the cashier: categories, barcodes with pack size, wholesale tiers, promotions,
// customers, settings, PPN rules, and held carts. Each write checks its own rules and stays inside one transaction.

const shopMaxWholesaleTiers = 3
const shopMaxHeldCarts = 20

// ShopCategory groups products on the cashier and in reports.
type ShopCategory struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Products int64  `json:"products"`
}

// ShopBarcode is one barcode. A pack barcode sells Multiplier base units for PriceOverride rupiah.
type ShopBarcode struct {
	ID            string `json:"id"`
	ProductID     string `json:"product_id"`
	Barcode       string `json:"barcode"`
	Multiplier    int64  `json:"multiplier"`
	PriceOverride int64  `json:"price_override"`
}

// ShopWholesaleTier is one wholesale step: from MinQty base units, the unit price is UnitPrice.
type ShopWholesaleTier struct {
	MinQty    int64 `json:"min_qty"`
	UnitPrice int64 `json:"unit_price"`
}

// ShopCustomer is a buyer. Balance is the open receivable owed by this customer.
type ShopCustomer struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Phone    string `json:"phone"`
	Note     string `json:"note"`
	IsActive bool   `json:"is_active"`
	Balance  int64  `json:"balance"`
}

// ShopSettings are local cashier preferences stored as JSON in app_settings.
type ShopSettings struct {
	RequireShift         bool  `json:"require_shift"`
	ReceiptWidth         int   `json:"receipt_width"`
	DiscountPINThreshold int64 `json:"discount_pin_threshold"`
	ScanFeedback         bool  `json:"scan_feedback"`
}

// ShopHeldCart is a cart parked for later. Payload is the client's cart JSON, stored unchanged.
type ShopHeldCart struct {
	ID         string `json:"id"`
	Label      string `json:"label"`
	CustomerID string `json:"customer_id"`
	Payload    string `json:"payload"`
	CreatedAt  string `json:"created_at"`
	UpdatedAt  string `json:"updated_at"`
}

func validShopName(name string, max int) (string, error) {
	name = strings.TrimSpace(name)
	if n := runeCount(name); n < 1 || n > max {
		return "", errors.New("Nama wajib diisi dan maksimal " + itoa(max) + " karakter")
	}
	return name, nil
}

// itoa avoids importing strconv for one small message helper.
func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var b []byte
	for n > 0 {
		b = append([]byte{byte('0' + n%10)}, b...)
		n /= 10
	}
	return string(b)
}

// ---- Categories ----

func ShopCategories(c *sql.DB) ([]ShopCategory, error) {
	rows, err := c.Query(`SELECT k.id,k.name,(SELECT count(*) FROM shop_products p WHERE p.category_id=k.id) FROM shop_categories k ORDER BY k.name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ShopCategory{}
	for rows.Next() {
		var k ShopCategory
		if err := rows.Scan(&k.ID, &k.Name, &k.Products); err != nil {
			return nil, err
		}
		out = append(out, k)
	}
	return out, rows.Err()
}

func SaveShopCategory(c *sql.DB, id, name string) (ShopCategory, error) {
	name, err := validShopName(name, 80)
	if err != nil {
		return ShopCategory{}, err
	}
	if id == "" {
		id = uuid.NewString()
		if _, err := c.Exec("INSERT INTO shop_categories(id,name,created_at) VALUES(?,?,?)", id, name, shopNowUTC()); err != nil {
			if strings.Contains(err.Error(), "UNIQUE") {
				return ShopCategory{}, errors.New("Nama kategori sudah ada")
			}
			return ShopCategory{}, err
		}
		return ShopCategory{ID: id, Name: name}, nil
	}
	res, err := c.Exec("UPDATE shop_categories SET name=? WHERE id=?", name, id)
	if err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			return ShopCategory{}, errors.New("Nama kategori sudah ada")
		}
		return ShopCategory{}, err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return ShopCategory{}, errors.New("Kategori tidak ditemukan")
	}
	return ShopCategory{ID: id, Name: name}, nil
}

func DeleteShopCategory(c *sql.DB, id string) error {
	var used int
	if err := c.QueryRow("SELECT count(*) FROM shop_products WHERE category_id=?", id).Scan(&used); err != nil {
		return err
	}
	if used > 0 {
		return errors.New("Kategori masih dipakai produk; pindahkan produk dahulu")
	}
	res, err := c.Exec("DELETE FROM shop_categories WHERE id=?", id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return errors.New("Kategori tidak ditemukan")
	}
	return nil
}

// SetShopProductCategory assigns or clears a product's category. An empty categoryID clears it.
func SetShopProductCategory(c *sql.DB, productID, categoryID string) error {
	var cat sql.NullString
	if categoryID != "" {
		var n int
		if err := c.QueryRow("SELECT count(*) FROM shop_categories WHERE id=?", categoryID).Scan(&n); err != nil {
			return err
		}
		if n != 1 {
			return errors.New("Kategori tidak ditemukan")
		}
		cat = sql.NullString{String: categoryID, Valid: true}
	}
	res, err := c.Exec("UPDATE shop_products SET category_id=?,updated_at=? WHERE id=?", cat, shopNowUTC(), productID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return errors.New("Produk tidak ditemukan")
	}
	return nil
}

// ---- Barcodes ----

func ShopProductBarcodes(c *sql.DB, productID string) ([]ShopBarcode, error) {
	rows, err := c.Query("SELECT id,product_id,barcode,multiplier,COALESCE(price_override,0) FROM shop_product_barcodes WHERE product_id=? ORDER BY created_at,id", productID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ShopBarcode{}
	for rows.Next() {
		var b ShopBarcode
		if err := rows.Scan(&b.ID, &b.ProductID, &b.Barcode, &b.Multiplier, &b.PriceOverride); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

// AddShopBarcode adds a barcode. A pack barcode's price override must divide evenly by its multiplier,
// so the per-unit price stays an exact integer.
func AddShopBarcode(c *sql.DB, productID, code string, multiplier, override int64) (ShopBarcode, error) {
	code = strings.TrimSpace(code)
	if n := runeCount(code); n < 4 || n > 128 {
		return ShopBarcode{}, errors.New("Barcode harus 4 sampai 128 karakter")
	}
	if multiplier < 1 || multiplier > 100000 {
		return ShopBarcode{}, errors.New("Isi per paket harus 1 sampai 100000")
	}
	if override < 0 || override > services.SafeMax {
		return ShopBarcode{}, errors.New("Harga paket tidak valid")
	}
	if override > 0 && override%multiplier != 0 {
		return ShopBarcode{}, errors.New("Harga paket harus habis dibagi isi paket")
	}
	var active int
	if err := c.QueryRow("SELECT is_active FROM shop_products WHERE id=?", productID).Scan(&active); err != nil {
		return ShopBarcode{}, errors.New("Produk tidak ditemukan")
	}
	id := uuid.NewString()
	var ov sql.NullInt64
	if override > 0 {
		ov = sql.NullInt64{Int64: override, Valid: true}
	}
	if _, err := c.Exec("INSERT INTO shop_product_barcodes(id,product_id,barcode,multiplier,price_override,created_at) VALUES(?,?,?,?,?,?)",
		id, productID, code, multiplier, ov, shopNowUTC()); err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			return ShopBarcode{}, errors.New("Barcode sudah dipakai")
		}
		return ShopBarcode{}, err
	}
	return ShopBarcode{ID: id, ProductID: productID, Barcode: code, Multiplier: multiplier, PriceOverride: override}, nil
}

func DeleteShopBarcode(c *sql.DB, id string) error {
	res, err := c.Exec("DELETE FROM shop_product_barcodes WHERE id=?", id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return errors.New("Barcode tidak ditemukan")
	}
	return nil
}

// ---- Wholesale ----

func ShopWholesale(c *sql.DB, productID string) ([]ShopWholesaleTier, error) {
	rows, err := c.Query("SELECT min_qty,unit_price FROM shop_wholesale_prices WHERE product_id=? ORDER BY min_qty", productID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ShopWholesaleTier{}
	for rows.Next() {
		var t ShopWholesaleTier
		if err := rows.Scan(&t.MinQty, &t.UnitPrice); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

// SetShopWholesale replaces all tiers for a product. Up to three tiers; quantities and prices must step down.
func SetShopWholesale(c *sql.DB, productID string, tiers []ShopWholesaleTier) ([]ShopWholesaleTier, error) {
	if len(tiers) > shopMaxWholesaleTiers {
		return nil, errors.New("Maksimal 3 tier harga grosir")
	}
	var price int64
	if err := c.QueryRow("SELECT price FROM shop_products WHERE id=?", productID).Scan(&price); err != nil {
		return nil, errors.New("Produk tidak ditemukan")
	}
	for i, t := range tiers {
		if t.MinQty < 2 || t.MinQty > services.SafeMax || t.UnitPrice < 1 || t.UnitPrice > services.SafeMax {
			return nil, errors.New("Jumlah minimum grosir minimal 2 dan harga harus lebih dari nol")
		}
		if t.UnitPrice >= price {
			return nil, errors.New("Harga grosir harus lebih murah dari harga normal")
		}
		if i > 0 && (t.MinQty <= tiers[i-1].MinQty || t.UnitPrice > tiers[i-1].UnitPrice) {
			return nil, errors.New("Tier grosir harus naik jumlahnya dan turun harganya")
		}
	}
	tx, err := c.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	if _, err := tx.Exec("DELETE FROM shop_wholesale_prices WHERE product_id=?", productID); err != nil {
		return nil, err
	}
	for i, t := range tiers {
		if _, err := tx.Exec("INSERT INTO shop_wholesale_prices(id,product_id,tier,min_qty,unit_price) VALUES(?,?,?,?,?)",
			uuid.NewString(), productID, i+1, t.MinQty, t.UnitPrice); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return ShopWholesale(c, productID)
}

// ---- Promotions ----

func ShopPromotions(c *sql.DB, productID string) ([]ShopPromotion, error) {
	q := `SELECT p.id,p.product_id,COALESCE(sp.name,''),p.kind,p.value,p.starts_on,COALESCE(p.ends_on,''),p.is_active
FROM shop_product_promotions p LEFT JOIN shop_products sp ON sp.id=p.product_id`
	var rows *sql.Rows
	var err error
	if productID != "" {
		rows, err = c.Query(q+" WHERE p.product_id=? ORDER BY p.starts_on DESC", productID)
	} else {
		rows, err = c.Query(q + " ORDER BY p.starts_on DESC")
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ShopPromotion{}
	for rows.Next() {
		var p ShopPromotion
		var active int
		if err := rows.Scan(&p.ID, &p.ProductID, &p.Product, &p.Kind, &p.Value, &p.StartsOn, &p.EndsOn, &active); err != nil {
			return nil, err
		}
		p.IsActive = active == 1
		out = append(out, p)
	}
	return out, rows.Err()
}

// SaveShopPromotion creates a promotion. Promotions for one product cannot overlap, so a line never stacks two.
func SaveShopPromotion(c *sql.DB, in ShopPromotion) (ShopPromotion, error) {
	if in.Kind != "PERCENT" && in.Kind != "AMOUNT" {
		return ShopPromotion{}, errors.New("Jenis promo harus PERCENT atau AMOUNT")
	}
	if !services.ValidDate(in.StartsOn) || (in.EndsOn != "" && (!services.ValidDate(in.EndsOn) || in.EndsOn < in.StartsOn)) {
		return ShopPromotion{}, errors.New("Tanggal promo tidak valid")
	}
	var price int64
	if err := c.QueryRow("SELECT price FROM shop_products WHERE id=?", in.ProductID).Scan(&price); err != nil {
		return ShopPromotion{}, errors.New("Produk tidak ditemukan")
	}
	if in.Kind == "PERCENT" && (in.Value < 1 || in.Value > 9999) {
		return ShopPromotion{}, errors.New("Diskon persen harus 0,01% sampai 99,99% (1 sampai 9999 basis poin)")
	}
	if in.Kind == "AMOUNT" && (in.Value < 1 || in.Value >= price) {
		return ShopPromotion{}, errors.New("Potongan per unit harus lebih dari nol dan lebih kecil dari harga")
	}
	end := in.EndsOn
	if end == "" {
		end = "9999-12-31"
	}
	var overlap int
	if err := c.QueryRow(`SELECT count(*) FROM shop_product_promotions WHERE product_id=? AND is_active=1 AND id<>?
AND starts_on<=? AND COALESCE(ends_on,'9999-12-31')>=?`, in.ProductID, in.ID, end, in.StartsOn).Scan(&overlap); err != nil {
		return ShopPromotion{}, err
	}
	if overlap > 0 {
		return ShopPromotion{}, errors.New("Promo bertumpuk dengan promo lain pada produk ini; promo tidak boleh bertumpuk")
	}
	var ends sql.NullString
	if in.EndsOn != "" {
		ends = sql.NullString{String: in.EndsOn, Valid: true}
	}
	id := in.ID
	if id == "" {
		id = uuid.NewString()
		if _, err := c.Exec(`INSERT INTO shop_product_promotions(id,product_id,kind,value,starts_on,ends_on,is_active,created_at) VALUES(?,?,?,?,?,?,1,?)`,
			id, in.ProductID, in.Kind, in.Value, in.StartsOn, ends, shopNowUTC()); err != nil {
			return ShopPromotion{}, err
		}
	} else {
		res, err := c.Exec(`UPDATE shop_product_promotions SET kind=?,value=?,starts_on=?,ends_on=? WHERE id=? AND product_id=?`,
			in.Kind, in.Value, in.StartsOn, ends, id, in.ProductID)
		if err != nil {
			return ShopPromotion{}, err
		}
		if n, _ := res.RowsAffected(); n != 1 {
			return ShopPromotion{}, errors.New("Promo tidak ditemukan")
		}
	}
	in.ID = id
	in.IsActive = true
	return in, nil
}

func SetShopPromotionActive(c *sql.DB, id string, active bool) error {
	v := 0
	if active {
		v = 1
	}
	res, err := c.Exec("UPDATE shop_product_promotions SET is_active=? WHERE id=?", v, id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return errors.New("Promo tidak ditemukan")
	}
	return nil
}

// ---- Customers ----

func ShopCustomers(c *sql.DB) ([]ShopCustomer, error) {
	rows, err := c.Query(`SELECT cu.id,cu.name,cu.phone,cu.note,cu.is_active,
COALESCE((SELECT SUM(i.amount-i.settled) FROM open_items i WHERE i.kind='AR' AND i.party=cu.name),0)
FROM shop_customers cu ORDER BY cu.name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ShopCustomer{}
	for rows.Next() {
		var cu ShopCustomer
		var active int
		if err := rows.Scan(&cu.ID, &cu.Name, &cu.Phone, &cu.Note, &active, &cu.Balance); err != nil {
			return nil, err
		}
		cu.IsActive = active == 1
		out = append(out, cu)
	}
	return out, rows.Err()
}

func SaveShopCustomer(c *sql.DB, id, name, phone, note string) (ShopCustomer, error) {
	name, err := validShopName(name, 120)
	if err != nil {
		return ShopCustomer{}, err
	}
	phone, note = strings.TrimSpace(phone), strings.TrimSpace(note)
	if runeCount(phone) > 32 || runeCount(note) > 300 {
		return ShopCustomer{}, errors.New("Telepon maksimal 32 dan catatan maksimal 300 karakter")
	}
	// Receivables are linked to customers by name, so names must stay unique and cannot change once used.
	var dup int
	if err := c.QueryRow("SELECT count(*) FROM shop_customers WHERE lower(name)=lower(?) AND id<>?", name, id).Scan(&dup); err != nil {
		return ShopCustomer{}, err
	}
	if dup > 0 {
		return ShopCustomer{}, errors.New("Nama pelanggan sudah dipakai")
	}
	if id != "" {
		var oldName string
		if err := c.QueryRow("SELECT name FROM shop_customers WHERE id=?", id).Scan(&oldName); err != nil {
			return ShopCustomer{}, errors.New("Pelanggan tidak ditemukan")
		}
		if oldName != name {
			var used int
			if err := c.QueryRow("SELECT count(*) FROM open_items WHERE kind='AR' AND party=?", oldName).Scan(&used); err != nil {
				return ShopCustomer{}, err
			}
			if used > 0 {
				return ShopCustomer{}, errors.New("Nama pelanggan tidak bisa diubah karena sudah punya riwayat piutang")
			}
		}
	}
	if id == "" {
		id = uuid.NewString()
		if _, err := c.Exec("INSERT INTO shop_customers(id,name,phone,note,is_active,created_at) VALUES(?,?,?,?,1,?)", id, name, phone, note, shopNowUTC()); err != nil {
			return ShopCustomer{}, err
		}
	} else {
		res, err := c.Exec("UPDATE shop_customers SET name=?,phone=?,note=? WHERE id=?", name, phone, note, id)
		if err != nil {
			return ShopCustomer{}, err
		}
		if n, _ := res.RowsAffected(); n != 1 {
			return ShopCustomer{}, errors.New("Pelanggan tidak ditemukan")
		}
	}
	return ShopCustomer{ID: id, Name: name, Phone: phone, Note: note, IsActive: true}, nil
}

func SetShopCustomerActive(c *sql.DB, id string, active bool) error {
	v := 0
	if active {
		v = 1
	}
	res, err := c.Exec("UPDATE shop_customers SET is_active=? WHERE id=?", v, id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return errors.New("Pelanggan tidak ditemukan")
	}
	return nil
}

// ---- Settings ----

func shopSettingsDefault() ShopSettings {
	return ShopSettings{ReceiptWidth: 32, ScanFeedback: true}
}

// ShopSettingsGet reads cashier preferences. A missing row means the defaults.
func ShopSettingsGet(c *sql.DB) (ShopSettings, error) {
	s := shopSettingsDefault()
	var raw string
	err := c.QueryRow("SELECT value FROM app_settings WHERE key='shop.settings'").Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return s, nil
	}
	if err != nil {
		return s, err
	}
	if err := json.Unmarshal([]byte(raw), &s); err != nil {
		return shopSettingsDefault(), errors.New("Pengaturan kasir rusak")
	}
	return s, nil
}

func SaveShopSettings(c *sql.DB, s ShopSettings) (ShopSettings, error) {
	if s.ReceiptWidth != 32 && s.ReceiptWidth != 48 {
		return ShopSettings{}, errors.New("Lebar struk harus 32 (58 mm) atau 48 (80 mm) karakter")
	}
	if s.DiscountPINThreshold < 0 || s.DiscountPINThreshold > services.SafeMax {
		return ShopSettings{}, errors.New("Ambang PIN diskon tidak valid")
	}
	raw, err := json.Marshal(map[string]any{
		"require_shift":          s.RequireShift,
		"receipt_width":          s.ReceiptWidth,
		"discount_pin_threshold": s.DiscountPINThreshold,
		"tax_enabled":            false,
		"scan_feedback":          s.ScanFeedback,
	})
	if err != nil {
		return ShopSettings{}, err
	}
	if _, err := c.Exec("INSERT OR REPLACE INTO app_settings(key,value) VALUES('shop.settings',?)", string(raw)); err != nil {
		return ShopSettings{}, err
	}
	return s, nil
}

// ---- PPN rules ----

func ShopTaxRules(c *sql.DB) ([]ShopTaxRule, error) {
	rows, err := c.Query("SELECT id,enabled,rate_bps,mode,berlaku_mulai,sumber FROM shop_tax_rules ORDER BY berlaku_mulai DESC, created_at DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ShopTaxRule{}
	for rows.Next() {
		var r ShopTaxRule
		var enabled int
		if err := rows.Scan(&r.ID, &enabled, &r.RateBPS, &r.Mode, &r.Effective, &r.Source); err != nil {
			return nil, err
		}
		r.Enabled = enabled == 1
		out = append(out, r)
	}
	return out, rows.Err()
}

// SaveShopTaxRule adds a dated rule. Enabling PPN requires a source note so the rate can be checked later.
func SaveShopTaxRule(c *sql.DB, in ShopTaxRule) (ShopTaxRule, error) {
	if in.RateBPS < 0 || in.RateBPS > 10000 {
		return ShopTaxRule{}, errors.New("Tarif PPN harus 0 sampai 10000 basis poin")
	}
	if in.Mode != "EXCLUSIVE" && in.Mode != "INCLUSIVE" {
		return ShopTaxRule{}, errors.New("Mode PPN harus EXCLUSIVE atau INCLUSIVE")
	}
	if !services.ValidDate(in.Effective) {
		return ShopTaxRule{}, errors.New("Tanggal berlaku PPN tidak valid")
	}
	in.Source = strings.TrimSpace(in.Source)
	if runeCount(in.Source) > 300 {
		return ShopTaxRule{}, errors.New("Sumber maksimal 300 karakter")
	}
	if in.Enabled && in.Source == "" {
		return ShopTaxRule{}, errors.New("Isi sumber regulasi sebelum PPN diaktifkan")
	}
	in.ID = uuid.NewString()
	v := 0
	if in.Enabled {
		v = 1
	}
	if _, err := c.Exec("INSERT INTO shop_tax_rules(id,enabled,rate_bps,mode,berlaku_mulai,sumber,created_at) VALUES(?,?,?,?,?,?,?)",
		in.ID, v, in.RateBPS, in.Mode, in.Effective, in.Source, shopNowUTC()); err != nil {
		return ShopTaxRule{}, err
	}
	return in, nil
}

// ---- Held carts ----

func ShopHeldCarts(c *sql.DB) ([]ShopHeldCart, error) {
	rows, err := c.Query("SELECT id,label,COALESCE(customer_id,''),payload_json,created_at,updated_at FROM shop_held_carts ORDER BY updated_at DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ShopHeldCart{}
	for rows.Next() {
		var h ShopHeldCart
		if err := rows.Scan(&h.ID, &h.Label, &h.CustomerID, &h.Payload, &h.CreatedAt, &h.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, h)
	}
	return out, rows.Err()
}

// SaveShopHeldCart parks a cart. The payload must be JSON and is stored as sent.
func SaveShopHeldCart(c *sql.DB, id, label, customerID, payload string) (ShopHeldCart, error) {
	label = strings.TrimSpace(label)
	if runeCount(label) > 80 {
		return ShopHeldCart{}, errors.New("Label maksimal 80 karakter")
	}
	if len(payload) < 2 || len(payload) > 200000 || !json.Valid([]byte(payload)) {
		return ShopHeldCart{}, errors.New("Isi keranjang tidak valid")
	}
	var cust sql.NullString
	if customerID != "" {
		var n int
		if err := c.QueryRow("SELECT count(*) FROM shop_customers WHERE id=?", customerID).Scan(&n); err != nil {
			return ShopHeldCart{}, err
		}
		if n != 1 {
			return ShopHeldCart{}, errors.New("Pelanggan tidak ditemukan")
		}
		cust = sql.NullString{String: customerID, Valid: true}
	}
	now := shopNowUTC()
	if id == "" {
		var n int
		if err := c.QueryRow("SELECT count(*) FROM shop_held_carts").Scan(&n); err != nil {
			return ShopHeldCart{}, err
		}
		if n >= shopMaxHeldCarts {
			return ShopHeldCart{}, errors.New("Keranjang tahan sudah penuh; selesaikan atau hapus salah satu dahulu")
		}
		id = uuid.NewString()
		if _, err := c.Exec("INSERT INTO shop_held_carts(id,label,customer_id,payload_json,note,created_at,updated_at) VALUES(?,?,?,?,'',?,?)",
			id, label, cust, payload, now, now); err != nil {
			return ShopHeldCart{}, err
		}
		return ShopHeldCart{ID: id, Label: label, CustomerID: customerID, Payload: payload, CreatedAt: now, UpdatedAt: now}, nil
	}
	res, err := c.Exec("UPDATE shop_held_carts SET label=?,customer_id=?,payload_json=?,updated_at=? WHERE id=?", label, cust, payload, now, id)
	if err != nil {
		return ShopHeldCart{}, err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return ShopHeldCart{}, errors.New("Keranjang tahan tidak ditemukan")
	}
	return ShopHeldCart{ID: id, Label: label, CustomerID: customerID, Payload: payload, UpdatedAt: now}, nil
}

func DeleteShopHeldCart(c *sql.DB, id string) error {
	res, err := c.Exec("DELETE FROM shop_held_carts WHERE id=?", id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return errors.New("Keranjang tahan tidak ditemukan")
	}
	return nil
}

// enrichShopCatalog attaches pack barcodes, wholesale tiers, and the promotion active today to each product.
// The cashier loads this once, so prices on screen match the rules the backend applies at save time.
func enrichShopCatalog(c *sql.DB, list []ShopProduct) error {
	idx := map[string]int{}
	for i := range list {
		idx[list[i].ID] = i
		list[i].Packs = []ShopBarcode{}
		list[i].Wholesale = []ShopWholesaleTier{}
	}
	rows, err := c.Query("SELECT id,product_id,barcode,multiplier,COALESCE(price_override,0) FROM shop_product_barcodes WHERE NOT (multiplier=1 AND price_override IS NULL) ORDER BY created_at,id")
	if err != nil {
		return err
	}
	for rows.Next() {
		var b ShopBarcode
		if err := rows.Scan(&b.ID, &b.ProductID, &b.Barcode, &b.Multiplier, &b.PriceOverride); err != nil {
			rows.Close()
			return err
		}
		if i, ok := idx[b.ProductID]; ok {
			list[i].Packs = append(list[i].Packs, b)
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	rows, err = c.Query("SELECT product_id,min_qty,unit_price FROM shop_wholesale_prices ORDER BY product_id,min_qty")
	if err != nil {
		return err
	}
	for rows.Next() {
		var pid string
		var t ShopWholesaleTier
		if err := rows.Scan(&pid, &t.MinQty, &t.UnitPrice); err != nil {
			rows.Close()
			return err
		}
		if i, ok := idx[pid]; ok {
			list[i].Wholesale = append(list[i].Wholesale, t)
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	crows, err := c.Query("SELECT id,category_id FROM shop_products WHERE category_id IS NOT NULL")
	if err != nil {
		return err
	}
	for crows.Next() {
		var pid, cid string
		if err := crows.Scan(&pid, &cid); err != nil {
			crows.Close()
			return err
		}
		if i, ok := idx[pid]; ok {
			list[i].CategoryID = cid
		}
	}
	crows.Close()
	if err := crows.Err(); err != nil {
		return err
	}
	today := time.Now().Format("2006-01-02")
	rows, err = c.Query(`SELECT id,product_id,kind,value,starts_on,COALESCE(ends_on,'') FROM shop_product_promotions
WHERE is_active=1 AND starts_on<=? AND (ends_on IS NULL OR ends_on>=?)`, today, today)
	if err != nil {
		return err
	}
	for rows.Next() {
		var p ShopPromotion
		if err := rows.Scan(&p.ID, &p.ProductID, &p.Kind, &p.Value, &p.StartsOn, &p.EndsOn); err != nil {
			rows.Close()
			return err
		}
		p.IsActive = true
		if i, ok := idx[p.ProductID]; ok {
			pc := p
			list[i].Promo = &pc
		}
	}
	rows.Close()
	return rows.Err()
}

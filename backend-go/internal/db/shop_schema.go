package db

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"

	"github.com/google/uuid"
)

// shopSchemaV16 is purely additive. Money is INTEGER rupiah; every amount is bounded by 9007199254740991.
// Sales, returns and corrections are append-only: a sale only moves COMPLETED -> VOID.
const shopSchemaV16 = `
CREATE TABLE IF NOT EXISTS shop_categories(
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL UNIQUE CHECK(length(name) BETWEEN 1 AND 80),
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shop_customers(
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
 phone TEXT NOT NULL DEFAULT '',
 note TEXT NOT NULL DEFAULT '',
 is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shop_shifts(
 id TEXT PRIMARY KEY,
 cashier_label TEXT NOT NULL DEFAULT '',
 opened_at TEXT NOT NULL,
 opening_float INTEGER NOT NULL CHECK(opening_float BETWEEN 0 AND 9007199254740991),
 closed_at TEXT,
 expected_cash INTEGER CHECK(expected_cash BETWEEN 0 AND 9007199254740991),
 counted_cash INTEGER CHECK(counted_cash BETWEEN 0 AND 9007199254740991),
 difference INTEGER CHECK(difference BETWEEN -9007199254740991 AND 9007199254740991),
 note TEXT NOT NULL DEFAULT '',
 CHECK((closed_at IS NULL AND expected_cash IS NULL AND counted_cash IS NULL AND difference IS NULL) OR (closed_at IS NOT NULL AND expected_cash IS NOT NULL AND counted_cash IS NOT NULL AND difference IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_shop_one_open_shift ON shop_shifts((1)) WHERE closed_at IS NULL;
CREATE TABLE IF NOT EXISTS shop_products(
 id TEXT PRIMARY KEY,
 inventory_item_id TEXT UNIQUE REFERENCES inventory_items(id) ON DELETE RESTRICT,
 sku TEXT NOT NULL UNIQUE CHECK(length(sku) BETWEEN 1 AND 32),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
 category_id TEXT REFERENCES shop_categories(id) ON DELETE RESTRICT,
 unit TEXT NOT NULL DEFAULT 'pcs' CHECK(length(unit) BETWEEN 1 AND 24),
 price INTEGER NOT NULL CHECK(price BETWEEN 1 AND 9007199254740991),
 initial_cost INTEGER CHECK(initial_cost BETWEEN 1 AND 9007199254740991),
 min_stock INTEGER CHECK(min_stock BETWEEN 0 AND 9007199254740991),
 tracks_stock INTEGER NOT NULL DEFAULT 0 CHECK(tracks_stock IN (0,1)),
 is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 CHECK(tracks_stock=0 OR inventory_item_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_shop_products_active_name ON shop_products(is_active,name,sku);
CREATE INDEX IF NOT EXISTS idx_shop_products_inventory ON shop_products(inventory_item_id);
CREATE TABLE IF NOT EXISTS shop_product_barcodes(
 id TEXT PRIMARY KEY,
 product_id TEXT NOT NULL REFERENCES shop_products(id) ON DELETE RESTRICT,
 barcode TEXT NOT NULL UNIQUE CHECK(length(barcode) BETWEEN 4 AND 128),
 multiplier INTEGER NOT NULL DEFAULT 1 CHECK(multiplier BETWEEN 1 AND 9007199254740991),
 price_override INTEGER CHECK(price_override BETWEEN 1 AND 9007199254740991),
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shop_barcodes_product ON shop_product_barcodes(product_id);
CREATE TABLE IF NOT EXISTS shop_wholesale_prices(
 id TEXT PRIMARY KEY,
 product_id TEXT NOT NULL REFERENCES shop_products(id) ON DELETE RESTRICT,
 tier INTEGER NOT NULL CHECK(tier BETWEEN 1 AND 3),
 min_qty INTEGER NOT NULL CHECK(min_qty BETWEEN 1 AND 9007199254740991),
 unit_price INTEGER NOT NULL CHECK(unit_price BETWEEN 1 AND 9007199254740991),
 UNIQUE(product_id,tier),
 UNIQUE(product_id,min_qty)
);
CREATE TABLE IF NOT EXISTS shop_product_promotions(
 id TEXT PRIMARY KEY,
 product_id TEXT NOT NULL REFERENCES shop_products(id) ON DELETE RESTRICT,
 kind TEXT NOT NULL CHECK(kind IN ('PERCENT','AMOUNT')),
 value INTEGER NOT NULL CHECK(value BETWEEN 1 AND 9007199254740991),
 starts_on TEXT NOT NULL,
 ends_on TEXT,
 is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
 created_at TEXT NOT NULL,
 CHECK(ends_on IS NULL OR ends_on>=starts_on),
 CHECK(kind!='PERCENT' OR value<=10000)
);
CREATE INDEX IF NOT EXISTS idx_shop_promotions_product_dates ON shop_product_promotions(product_id,is_active,starts_on,ends_on);
CREATE TABLE IF NOT EXISTS shop_tax_rules(
 id TEXT PRIMARY KEY,
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 rate_bps INTEGER NOT NULL DEFAULT 0 CHECK(rate_bps BETWEEN 0 AND 10000),
 mode TEXT NOT NULL DEFAULT 'EXCLUSIVE' CHECK(mode IN ('EXCLUSIVE','INCLUSIVE')),
 berlaku_mulai TEXT NOT NULL,
 sumber TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shop_tax_effective ON shop_tax_rules(berlaku_mulai DESC);
CREATE TABLE IF NOT EXISTS shop_sales(
 id TEXT PRIMARY KEY,
 number TEXT NOT NULL UNIQUE CHECK(length(number)=17 AND substr(number,1,4)='TRX-'),
 idempotency_key TEXT NOT NULL UNIQUE,
 device_id TEXT NOT NULL,
 created_at TEXT NOT NULL,
 transaction_date TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK(status IN ('COMPLETED','VOID')),
 customer_id TEXT REFERENCES shop_customers(id) ON DELETE RESTRICT,
 shift_id TEXT REFERENCES shop_shifts(id) ON DELETE RESTRICT,
 open_item_id TEXT UNIQUE REFERENCES open_items(id) ON DELETE RESTRICT,
 subtotal INTEGER NOT NULL CHECK(subtotal BETWEEN 0 AND 9007199254740991),
 discount_total INTEGER NOT NULL CHECK(discount_total BETWEEN 0 AND 9007199254740991),
 tax_total INTEGER NOT NULL CHECK(tax_total BETWEEN 0 AND 9007199254740991),
 total INTEGER NOT NULL CHECK(total BETWEEN 0 AND 9007199254740991),
 paid_total INTEGER NOT NULL CHECK(paid_total BETWEEN 0 AND 9007199254740991),
 change_amount INTEGER NOT NULL DEFAULT 0 CHECK(change_amount BETWEEN 0 AND 9007199254740991),
 journal_id TEXT NOT NULL UNIQUE REFERENCES journals(id) ON DELETE RESTRICT,
 void_journal_id TEXT UNIQUE REFERENCES journals(id) ON DELETE RESTRICT,
 void_reason TEXT NOT NULL DEFAULT '',
 cashier_label TEXT NOT NULL DEFAULT '',
 note TEXT NOT NULL DEFAULT '',
 tax_rule_id TEXT REFERENCES shop_tax_rules(id) ON DELETE RESTRICT,
 CHECK((status='COMPLETED' AND void_journal_id IS NULL) OR (status='VOID' AND void_journal_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_shop_sales_created ON shop_sales(created_at DESC,id);
CREATE INDEX IF NOT EXISTS idx_shop_sales_date ON shop_sales(transaction_date DESC,number DESC);
CREATE INDEX IF NOT EXISTS idx_shop_sales_customer ON shop_sales(customer_id,transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_shop_sales_shift ON shop_sales(shift_id,created_at);
CREATE TABLE IF NOT EXISTS shop_sale_lines(
 id TEXT PRIMARY KEY,
 sale_id TEXT NOT NULL REFERENCES shop_sales(id) ON DELETE RESTRICT,
 product_id TEXT NOT NULL REFERENCES shop_products(id) ON DELETE RESTRICT,
 inventory_item_id TEXT REFERENCES inventory_items(id) ON DELETE RESTRICT,
 name_snapshot TEXT NOT NULL CHECK(length(name_snapshot) BETWEEN 1 AND 120),
 sku_snapshot TEXT NOT NULL CHECK(length(sku_snapshot) BETWEEN 1 AND 32),
 unit_snapshot TEXT NOT NULL,
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 9007199254740991),
 unit_price INTEGER NOT NULL CHECK(unit_price BETWEEN 1 AND 9007199254740991),
 gross_amount INTEGER NOT NULL CHECK(gross_amount BETWEEN 0 AND 9007199254740991),
 discount_amount INTEGER NOT NULL CHECK(discount_amount BETWEEN 0 AND 9007199254740991),
 net_amount INTEGER NOT NULL CHECK(net_amount BETWEEN 0 AND 9007199254740991),
 tax_amount INTEGER NOT NULL CHECK(tax_amount BETWEEN 0 AND 9007199254740991),
 cost_amount INTEGER NOT NULL DEFAULT 0 CHECK(cost_amount BETWEEN 0 AND 9007199254740991),
 price_source TEXT NOT NULL DEFAULT 'NORMAL' CHECK(price_source IN ('NORMAL','WHOLESALE','PROMOTION','OVERRIDE')),
 fifo_layers_json TEXT NOT NULL DEFAULT '[]',
 returned_qty INTEGER NOT NULL DEFAULT 0 CHECK(returned_qty BETWEEN 0 AND quantity),
 returned_cost INTEGER NOT NULL DEFAULT 0 CHECK(returned_cost BETWEEN 0 AND cost_amount)
);
CREATE INDEX IF NOT EXISTS idx_shop_sale_lines_sale ON shop_sale_lines(sale_id,id);
CREATE INDEX IF NOT EXISTS idx_shop_sale_lines_product ON shop_sale_lines(product_id,sale_id);
CREATE TABLE IF NOT EXISTS shop_sale_payments(
 id TEXT PRIMARY KEY,
 sale_id TEXT NOT NULL REFERENCES shop_sales(id) ON DELETE RESTRICT,
 method TEXT NOT NULL CHECK(method IN ('CASH','TRANSFER','QRIS','DEBIT','CREDIT')),
 amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 9007199254740991),
 account_id TEXT REFERENCES accounts(id) ON DELETE RESTRICT,
 reference TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shop_sale_payments_sale ON shop_sale_payments(sale_id,method);
CREATE TABLE IF NOT EXISTS shop_returns(
 id TEXT PRIMARY KEY,
 sale_id TEXT NOT NULL REFERENCES shop_sales(id) ON DELETE RESTRICT,
 idempotency_key TEXT NOT NULL UNIQUE,
 transaction_date TEXT NOT NULL,
 reason TEXT NOT NULL CHECK(length(reason) BETWEEN 1 AND 300),
 refund_method TEXT NOT NULL CHECK(refund_method IN ('CASH','TRANSFER','QRIS','DEBIT','CREDIT')),
 amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 9007199254740991),
 cost_amount INTEGER NOT NULL CHECK(cost_amount BETWEEN 0 AND 9007199254740991),
 journal_id TEXT NOT NULL UNIQUE REFERENCES journals(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shop_returns_sale ON shop_returns(sale_id,transaction_date,id);
CREATE TABLE IF NOT EXISTS shop_return_lines(
 id TEXT PRIMARY KEY,
 return_id TEXT NOT NULL REFERENCES shop_returns(id) ON DELETE RESTRICT,
 sale_line_id TEXT NOT NULL REFERENCES shop_sale_lines(id) ON DELETE RESTRICT,
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 9007199254740991),
 net_amount INTEGER NOT NULL CHECK(net_amount BETWEEN 0 AND 9007199254740991),
 tax_amount INTEGER NOT NULL CHECK(tax_amount BETWEEN 0 AND 9007199254740991),
 cost_amount INTEGER NOT NULL CHECK(cost_amount BETWEEN 0 AND 9007199254740991),
 fifo_layers_json TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS idx_shop_return_lines_sale_line ON shop_return_lines(sale_line_id);
CREATE TABLE IF NOT EXISTS shop_held_carts(
 id TEXT PRIMARY KEY,
 label TEXT NOT NULL DEFAULT '',
 customer_id TEXT REFERENCES shop_customers(id) ON DELETE RESTRICT,
 payload_json TEXT NOT NULL,
 note TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shop_held_carts_updated ON shop_held_carts(updated_at DESC);
CREATE TABLE IF NOT EXISTS shop_shift_cash_movements(
 id TEXT PRIMARY KEY,
 shift_id TEXT NOT NULL REFERENCES shop_shifts(id) ON DELETE RESTRICT,
 kind TEXT NOT NULL CHECK(kind IN ('IN','OUT')),
 amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 9007199254740991),
 reason TEXT NOT NULL CHECK(length(reason) BETWEEN 1 AND 300),
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shop_shift_cash_shift ON shop_shift_cash_movements(shift_id,created_at);
CREATE TABLE IF NOT EXISTS shop_stock_events(
 id TEXT PRIMARY KEY,
 product_id TEXT NOT NULL REFERENCES shop_products(id) ON DELETE RESTRICT,
 inventory_item_id TEXT REFERENCES inventory_items(id) ON DELETE RESTRICT,
 kind TEXT NOT NULL CHECK(kind IN ('SALE','RETURN','VOID','INITIAL','ADJUSTMENT')),
 quantity_delta INTEGER NOT NULL CHECK(quantity_delta BETWEEN -9007199254740991 AND 9007199254740991 AND quantity_delta!=0),
 cost_delta INTEGER NOT NULL CHECK(cost_delta BETWEEN -9007199254740991 AND 9007199254740991),
 journal_id TEXT REFERENCES journals(id) ON DELETE RESTRICT,
 posting_key TEXT NOT NULL UNIQUE,
 reason TEXT NOT NULL DEFAULT '',
 transaction_date TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shop_stock_events_product_date ON shop_stock_events(product_id,transaction_date,created_at);
`

// shopAccountSeed describes an account the cashier needs. The code is a preference only:
// the first free code in the same two-digit family is used when the preferred code belongs to another account.
type shopAccountSeed struct {
	key, code, name, category, normal string
}

var shopAccountSeeds = []shopAccountSeed{
	{"inventory", "1301", "Persediaan Barang Dagang", "ASSET", "DEBIT"},
	{"cogs", "5107", "Harga Pokok Penjualan", "EXPENSE", "DEBIT"},
	{"vat_output", "2201", "Utang PPN Keluaran", "LIABILITY", "CREDIT"},
	{"other_revenue", "4102", "Pendapatan Lain", "REVENUE", "CREDIT"},
	{"cash_shortage", "5105", "Beban Selisih Kas", "EXPENSE", "DEBIT"},
	{"stock_variance", "5106", "Beban Selisih Persediaan", "EXPENSE", "DEBIT"},
}

// ensureShopAccountTx returns the account id/code for a seed. It reuses an existing account only when
// name, category and normal balance match exactly (even if inactive, so the UI can ask the user to
// re-enable it instead of creating a duplicate). Otherwise it takes the first free code at or after the preferred one.
func ensureShopAccountTx(tx *sql.Tx, seed shopAccountSeed) (string, string, error) {
	if len(seed.code) != 4 {
		return "", "", fmt.Errorf("kode akun toko tidak valid: %s", seed.key)
	}
	prefix := seed.code[:2]
	start, err := strconv.Atoi(seed.code[2:])
	if err != nil {
		return "", "", err
	}
	for n := start; n <= 99; n++ {
		code := fmt.Sprintf("%s%02d", prefix, n)
		var id, name, category, normal string
		err = tx.QueryRow("SELECT id,name,category,normal_balance FROM accounts WHERE code=?", code).Scan(&id, &name, &category, &normal)
		if err == nil {
			if name == seed.name && category == seed.category && normal == seed.normal {
				return id, code, nil
			}
			continue
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return "", "", err
		}
		id = uuid.NewString()
		if _, err = tx.Exec("INSERT INTO accounts(id,code,name,category,normal_balance,is_active) VALUES(?,?,?,?,?,1)", id, code, seed.name, seed.category, seed.normal); err != nil {
			return "", "", err
		}
		return id, code, nil
	}
	return "", "", fmt.Errorf("tidak ada kode akun toko yang tersedia untuk %s", seed.key)
}

// migrateShopV16 creates the cashier tables and default settings inside the caller's transaction.
// It deliberately does not add cashier accounts: existing users' charts stay unchanged until the cashier is used.
// EnsureShopAccounts adds them on first use.
func migrateShopV16(tx *sql.Tx) error {
	if _, err := tx.Exec(shopSchemaV16); err != nil {
		return err
	}
	if _, err := tx.Exec(`INSERT OR IGNORE INTO app_settings(key,value) VALUES('shop.settings',?)`, `{"require_shift":false,"receipt_width":32,"discount_pin_threshold":0,"tax_enabled":false,"scan_feedback":true}`); err != nil {
		return err
	}
	if _, err := tx.Exec(`INSERT OR IGNORE INTO shop_tax_rules(id,enabled,rate_bps,mode,berlaku_mulai,sumber,created_at)
VALUES('shop-tax-unconfigured',0,0,'EXCLUSIVE','1900-01-01','Belum diatur. Periksa peraturan terbaru sebelum mengaktifkan PPN.',CURRENT_TIMESTAMP)`); err != nil {
		return err
	}
	if _, err := tx.Exec("PRAGMA user_version=16"); err != nil {
		return err
	}
	return nil
}

// EnsureShopAccounts makes sure every cashier account exists and is recorded in app_settings
// under shop.accounts.v1 (key -> {id, code}). Keys already recorded are left alone, so re-running is a no-op.
// Cashier services call it before any cashier posting.
func EnsureShopAccounts(c *sql.DB) error {
	tx, err := c.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	mapping := map[string]map[string]string{}
	var raw string
	err = tx.QueryRow("SELECT value FROM app_settings WHERE key='shop.accounts.v1'").Scan(&raw)
	if err == nil {
		if e := json.Unmarshal([]byte(raw), &mapping); e != nil {
			return fmt.Errorf("pemetaan akun toko rusak: %w", e)
		}
	} else if !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	changed := false
	for _, seed := range shopAccountSeeds {
		if entry, ok := mapping[seed.key]; ok && entry["id"] != "" {
			continue
		}
		id, code, e := ensureShopAccountTx(tx, seed)
		if e != nil {
			return e
		}
		mapping[seed.key] = map[string]string{"id": id, "code": code}
		changed = true
	}
	if !changed {
		return nil
	}
	encoded, err := json.Marshal(mapping)
	if err != nil {
		return err
	}
	if _, err = tx.Exec("INSERT OR REPLACE INTO app_settings(key,value) VALUES('shop.accounts.v1',?)", string(encoded)); err != nil {
		return err
	}
	return tx.Commit()
}

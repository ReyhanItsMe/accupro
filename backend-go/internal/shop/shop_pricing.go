package shop

import (
	"accupro/backend/internal/services"
	"database/sql"
	"errors"
	"math/big"
	"time"
)

// Pricing rules for the cashier. Priority per line: promotion > wholesale > barcode override > normal price.
// Promotions never stack, so a line gets exactly one of these prices. Amounts are integer rupiah per base unit.

// shopItemKey identifies one sale line: a product sold directly, or a product sold through one barcode.
type shopItemKey struct {
	productID string
	barcodeID string
}

// shopCartLine is one priced line of a cashier sale. Quantity is in base units: a barcode pack adds its
// multiplier per scan, so stock and cost use the same unit as the product.
type shopCartLine struct {
	productID string
	barcodeID string
	product   ShopProduct
	qty       int64
	unitPrice int64
	source    string
	gross     int64
	discount  int64
	net       int64
	tax       int64
	cost      int64
	consumed  []services.InventoryLayer
	item      services.InventoryItem
}

// shopBarcodeRef is one barcode row: a plain product barcode (multiplier 1) or a pack barcode.
type shopBarcodeRef struct {
	id         string
	productID  string
	multiplier int64
	override   sql.NullInt64
}

// ShopTaxRule is a dated PPN rule. Tax stays off unless a rule is enabled and has a source note.
type ShopTaxRule struct {
	ID        string `json:"id"`
	Enabled   bool   `json:"enabled"`
	RateBPS   int64  `json:"rate_bps"`
	Mode      string `json:"mode"`
	Effective string `json:"berlaku_mulai"`
	Source    string `json:"sumber"`
}

// ShopPromotion is a percent (basis points) or per-unit amount discount valid for a date range.
type ShopPromotion struct {
	ID        string `json:"id"`
	ProductID string `json:"product_id"`
	Product   string `json:"product_name"`
	Kind      string `json:"kind"`
	Value     int64  `json:"value"`
	StartsOn  string `json:"starts_on"`
	EndsOn    string `json:"ends_on"`
	IsActive  bool   `json:"is_active"`
}

// mulSafe multiplies two non-negative amounts and reports false when the result leaves the services.SafeMax integer range.
func mulSafe(a, b int64) (int64, bool) {
	if a < 0 || b < 0 {
		return 0, false
	}
	if a == 0 || b == 0 {
		return 0, true
	}
	if a > services.SafeMax/b {
		return 0, false
	}
	return a * b, true
}

// shopMulDiv returns floor(a*b/c) using big integers, so the intermediate product cannot overflow.
func shopMulDiv(a, b, c int64) int64 {
	r := new(big.Int).Mul(big.NewInt(a), big.NewInt(b))
	return r.Quo(r, big.NewInt(c)).Int64()
}

func shopBarcodeLookup(q services.SQLRunner, code string) (shopBarcodeRef, error) {
	var r shopBarcodeRef
	err := q.QueryRow("SELECT id,product_id,multiplier,price_override FROM shop_product_barcodes WHERE barcode=?", code).
		Scan(&r.id, &r.productID, &r.multiplier, &r.override)
	if errors.Is(err, sql.ErrNoRows) {
		return r, errors.New("Barcode " + code + " belum terdaftar")
	}
	return r, err
}

// shopActivePromo returns the promotion active on date for a product. Overlapping promotions are rejected on save.
func shopActivePromo(q services.SQLRunner, productID, date string) (ShopPromotion, bool, error) {
	var p ShopPromotion
	var active int
	err := q.QueryRow(`SELECT id,kind,value,starts_on,COALESCE(ends_on,''),is_active FROM shop_product_promotions
WHERE product_id=? AND is_active=1 AND starts_on<=? AND (ends_on IS NULL OR ends_on>=?) LIMIT 1`, productID, date, date).
		Scan(&p.ID, &p.Kind, &p.Value, &p.StartsOn, &p.EndsOn, &active)
	if errors.Is(err, sql.ErrNoRows) {
		return p, false, nil
	}
	if err != nil {
		return p, false, err
	}
	p.IsActive = active == 1
	return p, true, nil
}

// shopPromoUnit computes the per-unit promo price from the normal price.
func shopPromoUnit(price int64, p ShopPromotion) (int64, error) {
	var unit int64
	if p.Kind == "PERCENT" {
		unit = shopMulDiv(price, 10000-p.Value, 10000)
	} else {
		unit = price - p.Value
	}
	if unit < 1 {
		return 0, errors.New("promo membuat harga tidak valid")
	}
	return unit, nil
}

// shopWholesaleFor returns the highest tier whose minimum quantity the product's total base quantity reaches.
func shopWholesaleFor(q services.SQLRunner, productID string, qty int64) (int64, bool, error) {
	var unit int64
	err := q.QueryRow("SELECT unit_price FROM shop_wholesale_prices WHERE product_id=? AND min_qty<=? ORDER BY min_qty DESC LIMIT 1", productID, qty).Scan(&unit)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, err
	}
	return unit, true, nil
}

// shopTaxRuleFor returns the newest rule effective on date and whether it is enabled.
func shopTaxRuleFor(q services.SQLRunner, date string) (ShopTaxRule, bool, error) {
	var r ShopTaxRule
	var enabled int
	err := q.QueryRow(`SELECT id,enabled,rate_bps,mode,berlaku_mulai,sumber FROM shop_tax_rules
WHERE berlaku_mulai<=? ORDER BY berlaku_mulai DESC, created_at DESC LIMIT 1`, date).
		Scan(&r.ID, &enabled, &r.RateBPS, &r.Mode, &r.Effective, &r.Source)
	if errors.Is(err, sql.ErrNoRows) {
		return r, false, nil
	}
	if err != nil {
		return r, false, err
	}
	r.Enabled = enabled == 1
	return r, r.Enabled, nil
}

// shopNowUTC is the timestamp used for created_at columns, kept in one place for consistent ordering.
func shopNowUTC() string {
	return time.Now().UTC().Format(time.RFC3339Nano)
}

// shopPlanConsumption prices stock for several sale lines of one product, in line order, against one stock state.
// Each line gets its own cost and FIFO layers, so a void can restore every line exactly.
func shopPlanConsumption(q services.SQLRunner, item services.InventoryItem, qtys []int64) ([]int64, [][]services.InventoryLayer, error) {
	var total int64
	for _, qty := range qtys {
		if qty < 1 || total > item.Quantity {
			return nil, nil, errors.New("Stok tidak cukup")
		}
		total += qty
	}
	if item.Quantity < total {
		return nil, nil, errors.New("Stok tidak cukup")
	}
	costs := make([]int64, len(qtys))
	consumed := make([][]services.InventoryLayer, len(qtys))
	if item.Method == "AVERAGE" {
		stockQty, stockTotal := item.Quantity, item.TotalCost
		for i, qty := range qtys {
			var cost int64
			if qty == stockQty {
				cost = stockTotal
			} else {
				cost = shopMulDiv(stockTotal, qty, stockQty)
			}
			if cost <= 0 || cost > stockTotal {
				return nil, nil, errors.New("Nilai HPP tidak konsisten dengan persediaan")
			}
			costs[i] = cost
			stockQty -= qty
			stockTotal -= cost
		}
		return costs, consumed, nil
	}
	rows, err := q.Query("SELECT id,remaining_qty,unit_cost FROM inventory_layers WHERE item_id=? AND remaining_qty>0 ORDER BY purchased_at,id", item.ID)
	if err != nil {
		return nil, nil, err
	}
	var layers []services.InventoryLayer
	for rows.Next() {
		var l services.InventoryLayer
		if err = rows.Scan(&l.ID, &l.Qty, &l.Unit); err != nil {
			rows.Close()
			return nil, nil, err
		}
		layers = append(layers, l)
	}
	rows.Close()
	if err = rows.Err(); err != nil {
		return nil, nil, err
	}
	for i, qty := range qtys {
		remaining := qty
		for j := range layers {
			if remaining == 0 {
				break
			}
			use := layers[j].Qty
			if use > remaining {
				use = remaining
			}
			if use > 0 {
				costs[i] += use * layers[j].Unit
				consumed[i] = append(consumed[i], services.InventoryLayer{ID: layers[j].ID, Qty: use})
				layers[j].Qty -= use
				remaining -= use
			}
		}
		if remaining != 0 {
			return nil, nil, errors.New("Lapisan FIFO tidak cocok dengan jumlah stok")
		}
		if costs[i] <= 0 || costs[i] > item.TotalCost {
			return nil, nil, errors.New("Nilai HPP tidak konsisten dengan persediaan")
		}
	}
	return costs, consumed, nil
}

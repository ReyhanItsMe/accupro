package handlers

import (
	"database/sql"
	"encoding/json"
	"errors"

	"accupro/backend/internal/shop"
)

// shopCommands lists every Toko command. Core commands stay in dispatch; these go to dispatchShop.
var shopCommands = map[string]bool{
	"get_shop_products":         true,
	"save_shop_product":         true,
	"post_shop_stock_in":        true,
	"create_shop_sale":          true,
	"get_shop_sales":            true,
	"void_shop_sale":            true,
	"get_shop_categories":       true,
	"save_shop_category":        true,
	"delete_shop_category":      true,
	"set_shop_product_category": true,
	"get_shop_barcodes":         true,
	"add_shop_barcode":          true,
	"delete_shop_barcode":       true,
	"get_shop_wholesale":        true,
	"set_shop_wholesale":        true,
	"get_shop_promotions":       true,
	"save_shop_promotion":       true,
	"set_shop_promotion_active": true,
	"get_shop_customers":        true,
	"save_shop_customer":        true,
	"set_shop_customer_active":  true,
	"get_shop_settings":         true,
	"save_shop_settings":        true,
	"get_shop_tax_rules":        true,
	"save_shop_tax_rule":        true,
	"get_shop_held_carts":       true,
	"save_shop_held_cart":       true,
	"delete_shop_held_cart":     true,
	"get_shop_shift":            true,
	"get_shop_shift_history":    true,
	"open_shop_shift":           true,
	"add_shop_cash_movement":    true,
	"close_shop_shift":          true,
	"create_shop_return":        true,
	"get_shop_returns":          true,
	"get_shop_report":           true,
	"get_shop_receivables":      true,
	"pay_shop_receivable":       true,
}

// dispatchShop runs the Toko commands. Each case returns; behavior is the same as when it lived in dispatch.
func (a *Engine) dispatchShop(cmd string, raw json.RawMessage, c *sql.DB) (any, error) {
	switch cmd {
	case "get_shop_products":
		return shop.ShopProducts(c)
	case "save_shop_product":
		var p shop.ShopProductInput
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.SaveShopProduct(c, p)
	case "post_shop_stock_in":
		var p struct {
			ProductID string `json:"product_id"`
			Quantity  int64  `json:"quantity"`
			UnitCost  int64  `json:"unit_cost"`
			Date      string `json:"transaction_date"`
			Method    string `json:"method"`
			Key       string `json:"idempotency_key"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.PostShopStockIn(c, p.ProductID, p.Quantity, p.UnitCost, p.Date, p.Method, p.Key)
	case "create_shop_sale":
		var p shop.ShopSaleInput
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.CreateShopSale(c, a.Device, p)
	case "get_shop_sales":
		var p struct {
			Limit int `json:"limit"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.ShopSales(c, p.Limit)
	case "void_shop_sale":
		var p struct {
			SaleID string `json:"sale_id"`
			Reason string `json:"reason"`
			Date   string `json:"transaction_date"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.VoidShopSale(c, p.SaleID, p.Reason, p.Date)
	case "get_shop_categories":
		return shop.ShopCategories(c)
	case "save_shop_category":
		var p struct {
			ID   string `json:"id"`
			Name string `json:"name"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.SaveShopCategory(c, p.ID, p.Name)
	case "delete_shop_category":
		var p struct {
			ID string `json:"id"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return nil, shop.DeleteShopCategory(c, p.ID)
	case "set_shop_product_category":
		var p struct {
			ProductID  string `json:"product_id"`
			CategoryID string `json:"category_id"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return nil, shop.SetShopProductCategory(c, p.ProductID, p.CategoryID)
	case "get_shop_barcodes":
		var p struct {
			ProductID string `json:"product_id"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.ShopProductBarcodes(c, p.ProductID)
	case "add_shop_barcode":
		var p struct {
			ProductID     string `json:"product_id"`
			Barcode       string `json:"barcode"`
			Multiplier    int64  `json:"multiplier"`
			PriceOverride int64  `json:"price_override"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.AddShopBarcode(c, p.ProductID, p.Barcode, p.Multiplier, p.PriceOverride)
	case "delete_shop_barcode":
		var p struct {
			ID string `json:"id"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return nil, shop.DeleteShopBarcode(c, p.ID)
	case "get_shop_wholesale":
		var p struct {
			ProductID string `json:"product_id"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.ShopWholesale(c, p.ProductID)
	case "set_shop_wholesale":
		var p struct {
			ProductID string                   `json:"product_id"`
			Tiers     []shop.ShopWholesaleTier `json:"tiers"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.SetShopWholesale(c, p.ProductID, p.Tiers)
	case "get_shop_promotions":
		var p struct {
			ProductID string `json:"product_id"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.ShopPromotions(c, p.ProductID)
	case "save_shop_promotion":
		var p shop.ShopPromotion
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.SaveShopPromotion(c, p)
	case "set_shop_promotion_active":
		var p struct {
			ID     string `json:"id"`
			Active bool   `json:"is_active"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return nil, shop.SetShopPromotionActive(c, p.ID, p.Active)
	case "get_shop_customers":
		return shop.ShopCustomers(c)
	case "save_shop_customer":
		var p struct {
			ID    string `json:"id"`
			Name  string `json:"name"`
			Phone string `json:"phone"`
			Note  string `json:"note"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.SaveShopCustomer(c, p.ID, p.Name, p.Phone, p.Note)
	case "set_shop_customer_active":
		var p struct {
			ID     string `json:"id"`
			Active bool   `json:"is_active"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return nil, shop.SetShopCustomerActive(c, p.ID, p.Active)
	case "get_shop_settings":
		return shop.ShopSettingsGet(c)
	case "save_shop_settings":
		var p shop.ShopSettings
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.SaveShopSettings(c, p)
	case "get_shop_tax_rules":
		return shop.ShopTaxRules(c)
	case "save_shop_tax_rule":
		var p shop.ShopTaxRule
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.SaveShopTaxRule(c, p)
	case "get_shop_held_carts":
		return shop.ShopHeldCarts(c)
	case "save_shop_held_cart":
		var p struct {
			ID         string `json:"id"`
			Label      string `json:"label"`
			CustomerID string `json:"customer_id"`
			Payload    string `json:"payload"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.SaveShopHeldCart(c, p.ID, p.Label, p.CustomerID, p.Payload)
	case "delete_shop_held_cart":
		var p struct {
			ID string `json:"id"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return nil, shop.DeleteShopHeldCart(c, p.ID)
	case "get_shop_shift":
		s, open, err := shop.ShopOpenShift(c)
		if err != nil {
			return nil, err
		}
		return map[string]any{"open": open, "shift": s}, nil
	case "get_shop_shift_history":
		var p struct {
			Limit int `json:"limit"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.ShopShiftHistory(c, p.Limit)
	case "open_shop_shift":
		var p struct {
			Label        string `json:"cashier_label"`
			OpeningFloat int64  `json:"opening_float"`
			Note         string `json:"note"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.OpenShopShift(c, p.Label, p.OpeningFloat, p.Note)
	case "add_shop_cash_movement":
		var p struct {
			Kind   string `json:"kind"`
			Amount int64  `json:"amount"`
			Reason string `json:"reason"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.AddShopCashMovement(c, p.Kind, p.Amount, p.Reason)
	case "close_shop_shift":
		var p struct {
			Counted int64  `json:"counted_cash"`
			Note    string `json:"note"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.CloseShopShift(c, p.Counted, p.Note)
	case "create_shop_return":
		var p shop.ShopReturnInput
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.CreateShopReturn(c, p)
	case "get_shop_returns":
		var p struct {
			SaleID string `json:"sale_id"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.ShopReturnsForSale(c, p.SaleID)
	case "get_shop_report":
		var p struct {
			From string `json:"from"`
			To   string `json:"to"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.ShopSalesReport(c, p.From, p.To)
	case "get_shop_receivables":
		var p struct {
			CustomerID string `json:"customer_id"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.ShopCustomerReceivables(c, p.CustomerID)
	case "pay_shop_receivable":
		var p struct {
			ItemID string `json:"item_id"`
			Method string `json:"method"`
			Date   string `json:"transaction_date"`
			Key    string `json:"idempotency_key"`
			Amount int64  `json:"amount"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return shop.PayShopReceivable(c, p.ItemID, p.Method, p.Date, p.Key, p.Amount)
	}
	return nil, errors.New("perintah toko tidak dikenal: " + cmd)
}

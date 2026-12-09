package handlers

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"
)

// TestShopCommandsRouteThroughInvoke runs the shift, return, report, and receivable commands end to end
// through the same Invoke entry point the app uses. Each command must reach its handler, not the default branch.
func TestShopCommandsRouteThroughInvoke(t *testing.T) {
	dir := t.TempDir()
	dev := "AP-1234ABCD"
	a, err := New(dir, dev, bytes.Repeat([]byte{7}, 32))
	if err != nil {
		t.Fatal(err)
	}
	call := func(cmd string, p any) (json.RawMessage, error) {
		b, _ := json.Marshal(p)
		raw, err := a.Invoke(cmd, b)
		if err != nil && strings.Contains(err.Error(), "LEGACY_MIGRATION_REQUIRED") {
			t.Fatalf("%s fell through to the default branch: %v", cmd, err)
		}
		return raw, err
	}

	raw, err := call("get_shop_shift", map[string]any{})
	if err != nil || !strings.Contains(string(raw), `"open":false`) {
		t.Fatalf("shift before open: %s %v", raw, err)
	}
	if _, err := call("open_shop_shift", map[string]any{"cashier_label": "Kasir 1", "opening_float": 50000, "note": ""}); err != nil {
		t.Fatal(err)
	}
	if _, err := call("open_shop_shift", map[string]any{"cashier_label": "Kasir 2", "opening_float": 0, "note": ""}); err == nil {
		t.Fatal("second open shift must be rejected")
	}
	if _, err := call("add_shop_cash_movement", map[string]any{"kind": "IN", "amount": 10000, "reason": "Tambah kembalian"}); err != nil {
		t.Fatal(err)
	}
	if _, err := call("add_shop_cash_movement", map[string]any{"kind": "SIDEWAYS", "amount": 1, "reason": "salah"}); err == nil {
		t.Fatal("unknown cash movement kind must be rejected")
	}
	if _, err := call("close_shop_shift", map[string]any{"counted_cash": 60000, "note": ""}); err != nil {
		t.Fatal(err)
	}
	raw, err = call("get_shop_shift_history", map[string]any{"limit": 10})
	if err != nil || !strings.Contains(string(raw), `"cashier_label":"Kasir 1"`) {
		t.Fatalf("history: %s %v", raw, err)
	}

	if _, err := call("save_shop_customer", map[string]any{"name": "Siti", "phone": "", "note": ""}); err != nil {
		t.Fatal(err)
	}
	if _, err := call("save_shop_customer", map[string]any{"name": "siti", "phone": "", "note": ""}); err == nil {
		t.Fatal("duplicate customer name must be rejected")
	}
	raw, err = call("get_shop_customers", map[string]any{})
	if err != nil || !strings.Contains(string(raw), `"name":"Siti"`) {
		t.Fatalf("customers: %s %v", raw, err)
	}

	raw, err = call("get_shop_settings", map[string]any{})
	if err != nil || !strings.Contains(string(raw), `"receipt_width":32`) {
		t.Fatalf("settings default: %s %v", raw, err)
	}
	if _, err := call("save_shop_settings", map[string]any{"require_shift": true, "receipt_width": 48, "discount_pin_threshold": 0, "scan_feedback": true}); err != nil {
		t.Fatal(err)
	}
	if _, err := call("save_shop_settings", map[string]any{"receipt_width": 40}); err == nil {
		t.Fatal("receipt width other than 32 or 48 must be rejected")
	}

	if _, err := call("get_shop_report", map[string]any{"from": "2026-08-01", "to": "2026-08-31"}); err != nil {
		t.Fatal(err)
	}
	if _, err := call("get_shop_receivables", map[string]any{"customer_id": "unknown"}); err != nil {
		t.Fatalf("receivables for an unknown customer should be an empty list: %v", err)
	}
	if _, err := call("pay_shop_receivable", map[string]any{"item_id": "missing", "method": "CASH", "transaction_date": "2026-08-05", "idempotency_key": "k1", "amount": 1000}); err == nil {
		t.Fatal("paying a missing receivable must fail")
	}
	if _, err := call("create_shop_return", map[string]any{"idempotency_key": "r1", "sale_id": "missing", "transaction_date": "2026-08-05", "reason": "rusak", "refund_method": "CASH", "lines": []any{}}); err == nil {
		t.Fatal("return for a missing sale must fail")
	}
	if _, err := call("get_shop_returns", map[string]any{"sale_id": "missing"}); err != nil {
		t.Fatalf("returns for a missing sale should be an empty list: %v", err)
	}
	if _, err := call("get_shop_held_carts", map[string]any{}); err != nil {
		t.Fatal(err)
	}
	if _, err := call("get_shop_categories", map[string]any{}); err != nil {
		t.Fatal(err)
	}
	if _, err := call("get_shop_tax_rules", map[string]any{}); err != nil {
		t.Fatal(err)
	}
}

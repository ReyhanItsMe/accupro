package services

import (
	"accupro/backend/internal/db"
	"accupro/backend/internal/models"
	"bytes"
	"testing"
)

func TestInventoryValuationFIFOAndAverage(t *testing.T) {
	s, e := db.New(t.TempDir(), bytes.Repeat([]byte{20}, 32))
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	get := func(code string) string {
		var x string
		if err := s.DB.QueryRow("SELECT id FROM accounts WHERE code=?", code).Scan(&x); err != nil {
			t.Fatal(err)
		}
		return x
	}
	inv, e := CreateAccount(s.DB, models.Account{Code: "1301", Name: "Inventory", Category: "ASSET", NormalBalance: "DEBIT"})
	if e != nil {
		t.Fatal(e)
	}
	cash, cogs, revenue := get("1101"), get("5101"), get("4101")
	for _, method := range []string{"FIFO", "AVERAGE"} {
		item, e := CreateInventoryItem(s.DB, method, method, method, inv.ID, cogs, revenue)
		if e != nil {
			t.Fatal(e)
		}
		move := func(kind, date, key string, qty, price int64) any {
			t.Helper()
			r, e := PostInventory(s.DB, item.ID, kind, date, cash, key, qty, price)
			if e != nil {
				t.Fatalf("%s %s: %v", method, kind, e)
			}
			return r
		}
		move("PURCHASE", "2026-08-01", method+"-buy-01", 2, 100)
		move("PURCHASE", "2026-08-02", method+"-buy-02", 2, 200)
		if _, e = PostInventory(s.DB, item.ID, "SALE", "2026-08-03", cash, method+"-overstock", 5, 300); e == nil {
			t.Fatal("oversold")
		}
		r := move("SALE", "2026-08-03", method+"-sale-01", 3, 300).(map[string]any)
		expected := int64(400)
		remaining := int64(200)
		if method == "AVERAGE" {
			expected = 450
			remaining = 150
		}
		if r["cost"].(int64) != expected {
			t.Fatalf("%s cost %+v", method, r)
		}
		items, e := InventoryItems(s.DB)
		if e != nil {
			t.Fatal(e)
		}
		for _, v := range items {
			if v.ID == item.ID && (v.Quantity != 1 || v.TotalCost != remaining) {
				t.Fatalf("%s inventory %+v", method, v)
			}
		}
		if _, e = PostInventory(s.DB, item.ID, "SALE", "2026-08-03", cash, method+"-sale-01", 1, 300); e == nil {
			t.Fatal("duplicate key accepted")
		}
	}
}

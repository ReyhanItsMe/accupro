package services

import (
	"accupro/backend/internal/models"
	"database/sql"
	"errors"
	"github.com/google/uuid"
	"math/big"
	"strings"
)

type InventoryItem struct {
	ID          string `json:"id"`
	SKU         string `json:"sku"`
	Name        string `json:"name"`
	Method      string `json:"method"`
	InventoryID string `json:"inventory_account_id"`
	COGSID      string `json:"cogs_account_id"`
	RevenueID   string `json:"revenue_account_id"`
	Quantity    int64  `json:"quantity"`
	TotalCost   int64  `json:"total_cost"`
}

func CreateInventoryItem(c *sql.DB, sku, name, method, inventoryID, cogsID, revenueID string) (InventoryItem, error) {
	item := InventoryItem{ID: uuid.NewString(), SKU: strings.TrimSpace(sku), Name: strings.TrimSpace(name), Method: method, InventoryID: inventoryID, COGSID: cogsID, RevenueID: revenueID}
	if len(item.SKU) < 1 || len(item.SKU) > 32 || len([]rune(item.Name)) < 1 || len([]rune(item.Name)) > 120 || (method != "FIFO" && method != "AVERAGE") {
		return InventoryItem{}, errors.New("SKU/nama/metode persediaan tidak valid")
	}
	var assetCode string
	if e := c.QueryRow("SELECT code FROM accounts WHERE id=?", inventoryID).Scan(&assetCode); e != nil || assetCode == "1101" || assetCode == "1102" || assetCode == "1201" {
		return InventoryItem{}, errors.New("Akun persediaan harus aset tersendiri, bukan kas/bank/piutang")
	}
	for _, a := range []struct{ id, category string }{{inventoryID, "ASSET"}, {cogsID, "EXPENSE"}, {revenueID, "REVENUE"}} {
		if e := accountCategory(c, a.id, a.category); e != nil {
			return InventoryItem{}, e
		}
	}
	_, e := c.Exec("INSERT INTO inventory_items(id,sku,name,method,inventory_account_id,cogs_account_id,revenue_account_id) VALUES(?,?,?,?,?,?,?)", item.ID, item.SKU, item.Name, item.Method, item.InventoryID, item.COGSID, item.RevenueID)
	return item, e
}
func InventoryItems(c *sql.DB) ([]InventoryItem, error) {
	rows, e := c.Query(`SELECT i.id,i.sku,i.name,i.method,i.inventory_account_id,i.cogs_account_id,i.revenue_account_id,i.quantity,i.total_cost
FROM inventory_items i WHERE NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='inventory_item' AND t.record_id=i.id)
ORDER BY i.sku`)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	out := []InventoryItem{}
	for rows.Next() {
		var r InventoryItem
		if e = rows.Scan(&r.ID, &r.SKU, &r.Name, &r.Method, &r.InventoryID, &r.COGSID, &r.RevenueID, &r.Quantity, &r.TotalCost); e != nil {
			return nil, e
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

type inventoryLayer struct {
	ID        string
	Qty, Unit int64
}

func PostInventory(c *sql.DB, id, kind, date, cashID, key string, qty, unitPrice int64) (any, error) {
	if id == "" || (kind != "PURCHASE" && kind != "SALE") || !validDate(date) || !validKey(key) || qty <= 0 || unitPrice <= 0 || qty > safe/unitPrice {
		return nil, errors.New("Transaksi persediaan tidak valid")
	}
	var item InventoryItem
	e := c.QueryRow(`SELECT i.id,i.sku,i.name,i.method,i.inventory_account_id,i.cogs_account_id,i.revenue_account_id,i.quantity,i.total_cost
FROM inventory_items i WHERE i.id=? AND NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='inventory_item' AND t.record_id=i.id)`, id).Scan(&item.ID, &item.SKU, &item.Name, &item.Method, &item.InventoryID, &item.COGSID, &item.RevenueID, &item.Quantity, &item.TotalCost)
	if e != nil {
		return nil, e
	}
	var last string
	if e = c.QueryRow("SELECT COALESCE(MAX(transaction_date),'') FROM inventory_movements WHERE item_id=?", id).Scan(&last); e != nil {
		return nil, e
	}
	if date < last {
		return nil, errors.New("Mutasi stok harus mengikuti urutan tanggal; tidak boleh mundur")
	}
	var code string
	var active int
	if e = c.QueryRow("SELECT code,is_active FROM accounts WHERE id=?", cashID).Scan(&code, &active); e != nil || active != 1 || (code != "1101" && code != "1102") {
		return nil, errors.New("Sumber/tujuan pembayaran harus kas atau bank aktif")
	}
	money := qty * unitPrice
	cost := money
	var consumed []inventoryLayer
	if kind == "SALE" {
		if item.Quantity < qty {
			return nil, errors.New("Stok tidak cukup")
		}
		if item.Method == "AVERAGE" {
			if qty == item.Quantity {
				cost = item.TotalCost
			} else {
				n := new(big.Int).Mul(big.NewInt(item.TotalCost), big.NewInt(qty))
				cost = n.Div(n, big.NewInt(item.Quantity)).Int64()
			}
		} else {
			rows, err := c.Query("SELECT id,remaining_qty,unit_cost FROM inventory_layers WHERE item_id=? AND remaining_qty>0 ORDER BY purchased_at,id", id)
			if err != nil {
				return nil, err
			}
			remaining := qty
			cost = 0
			for rows.Next() {
				var layer inventoryLayer
				if err = rows.Scan(&layer.ID, &layer.Qty, &layer.Unit); err != nil {
					rows.Close()
					return nil, err
				}
				use := layer.Qty
				if use > remaining {
					use = remaining
				}
				if use > 0 {
					cost += use * layer.Unit
					consumed = append(consumed, inventoryLayer{ID: layer.ID, Qty: use})
				}
				remaining -= use
				if remaining == 0 {
					break
				}
			}
			err = rows.Err()
			rows.Close()
			if err != nil {
				return nil, err
			}
			if remaining != 0 {
				return nil, errors.New("Lapisan FIFO tidak cocok dengan jumlah stok")
			}
		}
		if cost <= 0 || cost > item.TotalCost {
			return nil, errors.New("Nilai HPP tidak konsisten dengan persediaan")
		}
	} else if item.Quantity > safe-qty || item.TotalCost > safe-cost {
		return nil, errors.New("Persediaan melebihi batas aman")
	}
	lines := []models.CreateEntry{{AccountID: item.InventoryID, Debit: cost}, {AccountID: cashID, Credit: cost}}
	if kind == "SALE" {
		lines = []models.CreateEntry{{AccountID: cashID, Debit: money}, {AccountID: item.RevenueID, Credit: money}, {AccountID: item.COGSID, Debit: cost}, {AccountID: item.InventoryID, Credit: cost}}
	}
	moveID := uuid.NewString()
	j, e := createJournalTagged(c, date, kind+" inventory "+item.SKU, lines, "", "", func(tx *sql.Tx, j models.Journal) error {
		var err error
		if kind == "PURCHASE" {
			_, err = tx.Exec("UPDATE inventory_items SET quantity=quantity+?,total_cost=total_cost+? WHERE id=?", qty, cost, id)
			if err != nil {
				return err
			}
			if item.Method == "FIFO" {
				_, err = tx.Exec("INSERT INTO inventory_layers(id,item_id,remaining_qty,unit_cost,purchased_at) VALUES(?,?,?,?,?)", uuid.NewString(), id, qty, unitPrice, date)
				if err != nil {
					return err
				}
			}
		} else {
			result, e := tx.Exec("UPDATE inventory_items SET quantity=quantity-?,total_cost=total_cost-? WHERE id=? AND quantity>=? AND total_cost>=?", qty, cost, id, qty, cost)
			if e != nil {
				return e
			}
			n, e := result.RowsAffected()
			if e != nil {
				return e
			}
			if n != 1 {
				return errors.New("Stok berubah; ulangi transaksi")
			}
			for _, layer := range consumed {
				result, e = tx.Exec("UPDATE inventory_layers SET remaining_qty=remaining_qty-? WHERE id=? AND remaining_qty>=?", layer.Qty, layer.ID, layer.Qty)
				if e != nil {
					return e
				}
				n, e = result.RowsAffected()
				if e != nil || n != 1 {
					return errors.New("Lapisan FIFO berubah")
				}
			}
		}
		sales := int64(0)
		if kind == "SALE" {
			sales = money
		}
		_, err = tx.Exec("INSERT INTO inventory_movements(id,item_id,kind,quantity,total_cost,sales_amount,journal_id,posting_key,transaction_date) VALUES(?,?,?,?,?,?,?,?,?)", moveID, id, kind, qty, cost, sales, j.ID, "stock:"+key, date)
		return err
	})
	if e != nil {
		return nil, e
	}
	return map[string]any{"journal_id": j.ID, "quantity": qty, "cost": cost, "sales": money}, nil
}

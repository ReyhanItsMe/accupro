package services

import (
	"database/sql"

	"accupro/backend/internal/models"
)

// Shop bridge: the Toko module (internal/shop) reuses the costing, journal, and period rules in this package.
// Logic stays here so inventory and accounting keep one implementation. This file only exposes names.

// InventoryLayer is one FIFO layer consumed by a sale line.
type InventoryLayer = inventoryLayer

// SQLRunner is satisfied by *sql.DB and *sql.Tx.
type SQLRunner = sqlRunner

// SafeMax is the largest integer amount the ledger accepts.
const SafeMax = safe

// lastStockDateSQL is the latest stock date for an item across manual movements and cashier events.
const lastStockDateSQL = `SELECT COALESCE(MAX(d),'') FROM (SELECT transaction_date AS d FROM inventory_movements WHERE item_id=? UNION ALL SELECT transaction_date FROM shop_stock_events WHERE inventory_item_id=?)`

// LastStockDateSQL exposes the same query text to the Toko module.
const LastStockDateSQL = lastStockDateSQL

// ValidDate reports whether s is a YYYY-MM-DD date.
func ValidDate(s string) bool { return validDate(s) }

// ValidKey reports whether an idempotency key is well formed.
func ValidKey(key string) bool { return validKey(key) }

// PeriodClosed returns an error when the accounting period containing date is closed.
func PeriodClosed(c *sql.DB, date string) error { return Closed(c, date) }

// CreateJournalTagged writes a balanced journal and runs after inside the same transaction.
func CreateJournalTagged(c *sql.DB, date, description string, lines []models.CreateEntry, tag, key string, after func(*sql.Tx, models.Journal) error) (models.Journal, error) {
	return createJournalTagged(c, date, description, lines, tag, key, after)
}

// ApplyInventoryTx applies one stock movement inside an open transaction.
func ApplyInventoryTx(tx *sql.Tx, item InventoryItem, kind string, qty, cost, unitPrice int64, consumed []InventoryLayer, date string) error {
	return applyInventoryTx(tx, item, kind, qty, cost, unitPrice, consumed, date)
}

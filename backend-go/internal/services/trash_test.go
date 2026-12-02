package services

import (
	"accupro/backend/internal/db"
	"accupro/backend/internal/models"
	"testing"
	"time"
)

func TestTrashInventoryGroupRestoreAndPermanentDelete(t *testing.T) {
	s := testStore(t)
	inventoryAccount, err := CreateAccount(s.DB, models.Account{Code: "1301", Name: "Persediaan Sampah", Category: "ASSET", NormalBalance: "DEBIT"})
	if err != nil {
		t.Fatal(err)
	}
	item, err := CreateInventoryItem(s.DB, "SKU-TRASH-1", "Item untuk Sampah", "FIFO", inventoryAccount.ID, account(t, s, "5101"), account(t, s, "4101"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err = PostInventory(s.DB, item.ID, "PURCHASE", "2026-10-01", account(t, s, "1101"), "trash-inventory-buy", 2, 500); err != nil {
		t.Fatal(err)
	}
	trash, err := MoveToTrash(s.DB, "inventory_item", item.ID)
	if err != nil {
		t.Fatal(err)
	}
	if trash.RecordType != "inventory_item" || trash.RecordID != item.ID || trash.PurgeAt-trash.TrashedAt != 30*trashDaySeconds {
		t.Fatalf("unexpected trash record: %+v", trash)
	}
	items, err := InventoryItems(s.DB)
	if err != nil || len(items) != 0 {
		t.Fatalf("trashed inventory remained active: %+v %v", items, err)
	}
	journals, err := Journals(s.DB, "", "", "", 500, 0)
	if err != nil || len(journals) != 0 {
		t.Fatalf("trashed inventory journal remained active: %d %v", len(journals), err)
	}
	if err = RestoreTrash(s.DB, trash.ID); err != nil {
		t.Fatal(err)
	}
	items, err = InventoryItems(s.DB)
	if err != nil || len(items) != 1 || items[0].ID != item.ID || items[0].Quantity != 2 {
		t.Fatalf("inventory did not restore: %+v %v", items, err)
	}
	journals, err = Journals(s.DB, "", "", "", 500, 0)
	if err != nil || len(journals) != 1 {
		t.Fatalf("inventory journal did not restore: %d %v", len(journals), err)
	}
	trash, err = MoveToTrash(s.DB, "inventory_item", item.ID)
	if err != nil {
		t.Fatal(err)
	}
	if err = DeleteTrashItem(s.DB, trash.ID); err != nil {
		t.Fatal(err)
	}
	for table, want := range map[string]int{"inventory_items": 0, "inventory_layers": 0, "inventory_movements": 0, "journals": 0, "journal_entries": 0, "trash_items": 0, "trash_journal_links": 0} {
		var count int
		if err = s.DB.QueryRow("SELECT count(*) FROM " + table).Scan(&count); err != nil || count != want {
			t.Fatalf("%s count=%d want=%d err=%v", table, count, want, err)
		}
	}
}

func TestTrashOpenItemGroupsInvoiceAndPayments(t *testing.T) {
	s := testStore(t)
	created, err := CreateOpenItem(s.DB, "AR", "Pelanggan Sampah", "2026-09-01", "2026-09-30", "Invoice uji Sampah", account(t, s, "4101"), "trash-open-item", 1000)
	if err != nil {
		t.Fatal(err)
	}
	itemID := created.(map[string]string)["id"]
	if _, err = PayOpenItem(s.DB, itemID, "2026-09-15", account(t, s, "1101"), "trash-open-item-payment", 400); err != nil {
		t.Fatal(err)
	}
	trash, err := MoveToTrash(s.DB, "open_item", itemID)
	if err != nil {
		t.Fatal(err)
	}
	if len(mustListJournals(t, s)) != 0 {
		t.Fatal("invoice and payment journals must be hidden together")
	}
	openItems, err := ListOpenItems(s.DB, "AR", "2026-10-01")
	if err != nil || len(openItems.Items) != 0 {
		t.Fatalf("trashed invoice remained active: %+v %v", openItems, err)
	}
	if err = RestoreTrash(s.DB, trash.ID); err != nil {
		t.Fatal(err)
	}
	openItems, err = ListOpenItems(s.DB, "AR", "2026-10-01")
	if err != nil || len(openItems.Items) != 1 || openItems.Items[0].Outstanding != 600 {
		t.Fatalf("invoice/payment group did not restore: %+v %v", openItems, err)
	}
	trash, err = MoveToTrash(s.DB, "journal", mustOriginJournal(t, s, itemID))
	if err != nil {
		t.Fatal(err)
	}
	if trash.RecordType != "open_item" || trash.RecordID != itemID {
		t.Fatalf("journal should canonicalize to invoice group: %+v", trash)
	}
	if err = DeleteTrashItem(s.DB, trash.ID); err != nil {
		t.Fatal(err)
	}
	for table, want := range map[string]int{"open_items": 0, "open_item_payments": 0, "journals": 0, "journal_entries": 0} {
		var count int
		if err = s.DB.QueryRow("SELECT count(*) FROM " + table).Scan(&count); err != nil || count != want {
			t.Fatalf("%s count=%d want=%d err=%v", table, count, want, err)
		}
	}
}

func TestRestoreBlockedAfterPeriodCloseButExpiryCanPurge(t *testing.T) {
	s := testStore(t)
	journal, err := CreateJournal(s.DB, "2026-02-10", "Transaksi biasa", []models.CreateEntry{{AccountID: account(t, s, "1101"), Debit: 100}, {AccountID: account(t, s, "4101"), Credit: 100}})
	if err != nil {
		t.Fatal(err)
	}
	trash, err := MoveToTrash(s.DB, "journal", journal.ID)
	if err != nil {
		t.Fatal(err)
	}
	closing, err := CreateJournal(s.DB, "2026-02-28", "Jurnal tutup periode", []models.CreateEntry{{AccountID: account(t, s, "4101"), Debit: 100}, {AccountID: account(t, s, "3101"), Credit: 100}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.DB.Exec("INSERT INTO period_closures(period,journal_id,posting_key) VALUES(?,?,?)", "2026-02", closing.ID, "test-closure-after-trash"); err != nil {
		t.Fatal(err)
	}
	if err = RestoreTrash(s.DB, trash.ID); err == nil {
		t.Fatal("restore into a period closed after trashing should be rejected")
	}
	if _, err = s.DB.Exec("UPDATE trash_items SET purge_at=? WHERE id=?", time.Now().UTC().Unix()-1, trash.ID); err != nil {
		t.Fatal(err)
	}
	if err = PurgeExpiredTrash(s.DB); err != nil {
		t.Fatalf("expiry cleanup should permanently remove the old journal: %v", err)
	}
	var count int
	if err = s.DB.QueryRow("SELECT count(*) FROM journals WHERE id=?", journal.ID).Scan(&count); err != nil || count != 0 {
		t.Fatalf("expired journal count=%d err=%v", count, err)
	}
	if err = s.DB.QueryRow("SELECT count(*) FROM journals WHERE id=?", closing.ID).Scan(&count); err != nil || count != 1 {
		t.Fatalf("closing journal was affected: count=%d err=%v", count, err)
	}
}

func mustListJournals(t *testing.T, store *db.Store) []models.Journal {
	t.Helper()
	rows, err := Journals(store.DB, "", "", "", 500, 0)
	if err != nil {
		t.Fatal(err)
	}
	return rows
}

func mustOriginJournal(t *testing.T, store *db.Store, itemID string) string {
	t.Helper()
	var id string
	if err := store.DB.QueryRow("SELECT origin_journal_id FROM open_items WHERE id=?", itemID).Scan(&id); err != nil {
		t.Fatal(err)
	}
	return id
}

package services

import (
	"accupro/backend/internal/db"
	"bytes"
	"encoding/json"
	"testing"
)

func TestFiscalOpeningDraftPreviewPostAndPortableSnapshot(t *testing.T) {
	store, err := db.New(t.TempDir(), bytes.Repeat([]byte{11}, 32))
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	accountID := func(code string) string {
		var id string
		if e := store.DB.QueryRow("SELECT id FROM accounts WHERE code=?", code).Scan(&id); e != nil {
			t.Fatal(e)
		}
		return id
	}
	cash, equity, revenue, expense := accountID("1101"), accountID("3101"), accountID("4101"), accountID("5101")
	if _, err = SetFiscalStartMonth(store.DB, 4); err != nil {
		t.Fatal(err)
	}
	config, err := GetFiscalSettings(store.DB)
	if err != nil || config["start_month"] != 4 || config["locked"] != false {
		t.Fatalf("fiscal config=%v err=%v", config, err)
	}
	if _, err = SetFiscalStartMonth(store.DB, 13); err == nil {
		t.Fatal("invalid fiscal month accepted")
	}
	if _, err = SaveOpeningBalanceDraft(store.DB, 2026, []OpeningBalanceInput{{AccountID: cash, Debit: 1000}, {AccountID: equity, Credit: 1000}}); err != nil {
		t.Fatal(err)
	}
	if _, err = SaveOpeningBalanceDraft(store.DB, 2026, []OpeningBalanceInput{{AccountID: revenue, Credit: 100}, {AccountID: expense, Debit: 100}}); err == nil {
		t.Fatal("income statement account accepted as opening balance")
	}
	preview, err := PreviewOpeningBalance(store.DB, 2026)
	if err != nil {
		t.Fatal(err)
	}
	if preview["posting_date"] != "2026-04-01" || preview["total_debit"] != int64(1000) || preview["total_credit"] != int64(1000) {
		t.Fatalf("preview=%+v", preview)
	}
	fingerprint := preview["fingerprint"].(string)
	if _, err = PostOpeningBalance(store.DB, 2026, "stale"); err == nil {
		t.Fatal("stale preview fingerprint accepted")
	}
	if _, err = SaveOpeningBalanceDraft(store.DB, 2026, []OpeningBalanceInput{{AccountID: cash, Debit: 2000}, {AccountID: equity, Credit: 2000}}); err != nil {
		t.Fatal(err)
	}
	if _, err = PostOpeningBalance(store.DB, 2026, fingerprint); err == nil {
		t.Fatal("changed draft accepted with an old preview fingerprint")
	}
	preview, err = PreviewOpeningBalance(store.DB, 2026)
	if err != nil {
		t.Fatal(err)
	}
	fingerprint = preview["fingerprint"].(string)
	posted, err := PostOpeningBalance(store.DB, 2026, fingerprint)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = PostOpeningBalance(store.DB, 2026, fingerprint); err == nil {
		t.Fatal("opening balance posted twice")
	}
	config, err = GetFiscalSettings(store.DB)
	if err != nil || config["locked"] != true {
		t.Fatalf("fiscal month did not report its global lock: config=%v err=%v", config, err)
	}
	if _, err = SaveOpeningBalanceDraft(store.DB, 2026, []OpeningBalanceInput{{AccountID: cash, Debit: 2000}, {AccountID: equity, Credit: 2000}}); err == nil {
		t.Fatal("posted opening balance draft changed")
	}
	if _, err = SetFiscalStartMonth(store.DB, 5); err == nil {
		t.Fatal("fiscal month changed after opening balance posted")
	}
	opening, err := GetOpeningBalance(store.DB, 2026)
	if err != nil || !opening.Posted || opening.JournalID != posted["journal_id"] {
		t.Fatalf("opening=%+v err=%v", opening, err)
	}
	report, err := Report(store.DB, "BALANCE_SHEET", "", "2026-04-30")
	if err != nil || report.Assets != 2000 || report.Equity != 2000 {
		t.Fatalf("report=%+v err=%v", report, err)
	}
	content, err := SnapshotData(store.DB)
	if err != nil {
		t.Fatal(err)
	}
	var snapshot Snapshot
	if err = json.Unmarshal(content, &snapshot); err != nil {
		t.Fatal(err)
	}
	settings := map[string]string{}
	for _, row := range snapshot.Settings {
		if len(row) == 2 {
			settings[row[0].(string)] = row[1].(string)
		}
	}
	if settings[fiscalStartMonthSetting] != "4" || settings[fiscalOpeningKey("posted", 2026)] != posted["journal_id"] {
		t.Fatalf("fiscal settings missing from portable snapshot: %#v", settings)
	}
}

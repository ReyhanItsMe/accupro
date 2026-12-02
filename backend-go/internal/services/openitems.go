package services

import (
	"accupro/backend/internal/models"
	"database/sql"
	"errors"
	"fmt"
	"github.com/google/uuid"
	"strings"
	"time"
)

type OpenItem struct {
	ID          string `json:"id"`
	Kind        string `json:"kind"`
	Party       string `json:"party"`
	DueDate     string `json:"due_date"`
	Amount      int64  `json:"amount"`
	Settled     int64  `json:"settled"`
	Outstanding int64  `json:"outstanding"`
	AccountID   string `json:"account_id"`
	JournalID   string `json:"journal_id"`
	AgeDays     int    `json:"age_days"`
}
type Aging struct {
	Current    int64 `json:"current"`
	Days1to30  int64 `json:"days_1_30"`
	Days31to60 int64 `json:"days_31_60"`
	Days61to90 int64 `json:"days_61_90"`
	Over90     int64 `json:"over_90"`
}
type OpenItemList struct {
	Items              []OpenItem `json:"items"`
	Aging              Aging      `json:"aging"`
	LedgerBalance      int64      `json:"ledger_balance"`
	UnlinkedDifference int64      `json:"unlinked_difference"`
}

func validKey(key string) bool {
	return len(key) >= 8 && len(key) <= 120 && strings.TrimSpace(key) == key
}
func accountByCode(c *sql.DB, code string) (string, error) {
	var id string
	e := c.QueryRow("SELECT id FROM accounts WHERE code=? AND is_active=1", code).Scan(&id)
	return id, e
}
func CreateOpenItem(c *sql.DB, kind, party, date, due, description, recognizedID, key string, amount int64) (any, error) {
	party = strings.TrimSpace(party)
	description = strings.TrimSpace(description)
	if (kind != "AR" && kind != "AP") || !validDate(date) || !validDate(due) || due < date || len([]rune(party)) < 1 || len([]rune(party)) > 120 || len([]rune(description)) < 1 || len([]rune(description)) > 400 || !validKey(key) || amount < 1 || amount > safe {
		return nil, errors.New("Detail piutang/utang tidak valid")
	}
	var category string
	var active int
	if e := c.QueryRow("SELECT category,is_active FROM accounts WHERE id=?", recognizedID).Scan(&category, &active); e != nil || active != 1 || kind == "AR" && category != "REVENUE" || kind == "AP" && category != "EXPENSE" {
		return nil, errors.New("Pilih akun pendapatan untuk piutang atau akun beban untuk utang")
	}
	control := "1201"
	if kind == "AP" {
		control = "2101"
	}
	controlID, e := accountByCode(c, control)
	if e != nil {
		return nil, errors.New("Akun pengendali piutang/utang bawaan tidak aktif; aktifkan dahulu")
	}
	lines := []models.CreateEntry{{AccountID: controlID, Debit: amount}, {AccountID: recognizedID, Credit: amount}}
	if kind == "AP" {
		lines = []models.CreateEntry{{AccountID: recognizedID, Debit: amount}, {AccountID: controlID, Credit: amount}}
	}
	itemID := uuid.NewString()
	journal, e := createJournalTagged(c, date, description, lines, "", "", func(tx *sql.Tx, j models.Journal) error {
		_, err := tx.Exec("INSERT INTO open_items(id,kind,party,due_date,amount,account_id,origin_journal_id,posting_key,created_at) VALUES(?,?,?,?,?,?,?,?,?)", itemID, kind, party, due, amount, controlID, j.ID, "item:"+key, time.Now().UTC().Format(time.RFC3339Nano))
		return err
	})
	if e != nil {
		return nil, e
	}
	return map[string]string{"id": itemID, "journal_id": journal.ID, "reference_no": journal.ReferenceNo}, nil
}
func PayOpenItem(c *sql.DB, id, date, cashID, key string, amount int64) (any, error) {
	if id == "" || !validDate(date) || !validKey(key) || amount < 1 || amount > safe {
		return nil, errors.New("Pembayaran tidak valid")
	}
	var kind, control, origin string
	var total, settled int64
	e := c.QueryRow(`SELECT kind,account_id,amount,settled,j.transaction_date FROM open_items i JOIN journals j ON j.id=i.origin_journal_id
WHERE i.id=? AND NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='open_item' AND t.record_id=i.id)`, id).Scan(&kind, &control, &total, &settled, &origin)
	if e != nil {
		return nil, e
	}
	if date < origin || amount > total-settled {
		return nil, errors.New("Pembayaran sebelum transaksi atau melebihi saldo terbuka")
	}
	var code, category string
	var active int
	e = c.QueryRow("SELECT code,category,is_active FROM accounts WHERE id=?", cashID).Scan(&code, &category, &active)
	if e != nil || active != 1 || category != "ASSET" || (code != "1101" && code != "1102") {
		return nil, errors.New("Gunakan akun kas/bank bawaan yang aktif")
	}
	lines := []models.CreateEntry{{AccountID: cashID, Debit: amount}, {AccountID: control, Credit: amount}}
	if kind == "AP" {
		lines = []models.CreateEntry{{AccountID: control, Debit: amount}, {AccountID: cashID, Credit: amount}}
	}
	payID := uuid.NewString()
	j, e := createJournalTagged(c, date, fmt.Sprintf("Pembayaran %s %s", kind, id), lines, "", "", func(tx *sql.Tx, j models.Journal) error {
		result, err := tx.Exec("UPDATE open_items SET settled=settled+? WHERE id=? AND amount-settled>=?", amount, id, amount)
		if err != nil {
			return err
		}
		n, err := result.RowsAffected()
		if err != nil {
			return err
		}
		if n != 1 {
			return errors.New("Saldo terbuka telah berubah")
		}
		_, err = tx.Exec("INSERT INTO open_item_payments(id,item_id,journal_id,amount,paid_date,posting_key) VALUES(?,?,?,?,?,?)", payID, id, j.ID, amount, date, "payment:"+key)
		return err
	})
	if e != nil {
		return nil, e
	}
	return map[string]any{"journal_id": j.ID, "remaining": total - settled - amount}, nil
}
func ListOpenItems(c *sql.DB, kind, asOf string) (OpenItemList, error) {
	out := OpenItemList{Items: []OpenItem{}}
	if kind != "AR" && kind != "AP" || !validDate(asOf) {
		return out, errors.New("Jenis/tanggal aging tidak valid")
	}
	rows, e := c.Query(`SELECT i.id,i.kind,i.party,i.due_date,i.amount,COALESCE((SELECT SUM(p.amount) FROM open_item_payments p WHERE p.item_id=i.id AND p.paid_date<=?),0),i.account_id,i.origin_journal_id FROM open_items i JOIN journals j ON j.id=i.origin_journal_id WHERE i.kind=? AND j.transaction_date<=?
AND NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='open_item' AND t.record_id=i.id) ORDER BY i.due_date,i.id LIMIT 10001`, asOf, kind, asOf)
	if e != nil {
		return out, e
	}
	defer rows.Close()
	day, _ := time.Parse("2006-01-02", asOf)
	for rows.Next() {
		var r OpenItem
		if e = rows.Scan(&r.ID, &r.Kind, &r.Party, &r.DueDate, &r.Amount, &r.Settled, &r.AccountID, &r.JournalID); e != nil {
			return out, e
		}
		r.Outstanding = r.Amount - r.Settled
		due, _ := time.Parse("2006-01-02", r.DueDate)
		r.AgeDays = int(day.Sub(due).Hours() / 24)
		if r.Outstanding > 0 {
			switch {
			case r.AgeDays <= 0:
				out.Aging.Current += r.Outstanding
			case r.AgeDays <= 30:
				out.Aging.Days1to30 += r.Outstanding
			case r.AgeDays <= 60:
				out.Aging.Days31to60 += r.Outstanding
			case r.AgeDays <= 90:
				out.Aging.Days61to90 += r.Outstanding
			default:
				out.Aging.Over90 += r.Outstanding
			}
		}
		out.Items = append(out.Items, r)
	}
	if e = rows.Err(); e != nil {
		return out, e
	}
	if len(out.Items) > 10000 {
		return OpenItemList{}, errors.New("Terlalu banyak piutang/utang untuk daftar ini")
	}
	rows.Close()
	positions, err := Balances(c, "", asOf)
	if err != nil {
		return out, err
	}
	control := "1201"
	if kind == "AP" {
		control = "2101"
	}
	var outstanding int64
	for _, r := range out.Items {
		outstanding += r.Outstanding
	}
	for _, r := range positions {
		if r.Code == control {
			out.LedgerBalance = r.Balance
		}
	}
	out.UnlinkedDifference = out.LedgerBalance - outstanding
	return out, nil
}

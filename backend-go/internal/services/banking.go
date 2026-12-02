package services

import (
	"accupro/backend/internal/models"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"github.com/google/uuid"
	"strings"
	"time"
)

type BankEntry struct {
	EntryID     string `json:"entry_id"`
	Date        string `json:"date"`
	Description string `json:"description"`
	Debit       int64  `json:"debit"`
	Credit      int64  `json:"credit"`
	Cleared     bool   `json:"cleared"`
}
type BankReconciliation struct {
	AsOf        string      `json:"as_of"`
	Statement   int64       `json:"statement_balance"`
	Book        int64       `json:"book_balance"`
	Cleared     int64       `json:"cleared_balance"`
	Difference  int64       `json:"difference"`
	Entries     []BankEntry `json:"entries"`
	Fingerprint string      `json:"fingerprint"`
}

type BankReconciliationRecord struct {
	AsOf      string `json:"as_of"`
	Statement int64  `json:"statement_balance"`
	Book      int64  `json:"book_balance"`
	Cleared   int64  `json:"cleared_balance"`
}

type PettyCashEvent struct {
	ID          string `json:"id"`
	Date        string `json:"date"`
	Kind        string `json:"kind"`
	Description string `json:"description"`
}

func PettyCashEvents(c *sql.DB) ([]PettyCashEvent, error) {
	rows, err := c.Query(`SELECT p.id,j.transaction_date,p.kind,j.description
FROM petty_cash_events p JOIN journals j ON j.id=p.journal_id
WHERE NOT EXISTS (SELECT 1 FROM trash_journal_links x WHERE x.journal_id=j.id)
ORDER BY j.transaction_date DESC,j.created_at DESC,p.id DESC LIMIT 10000`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []PettyCashEvent{}
	for rows.Next() {
		var item PettyCashEvent
		if err = rows.Scan(&item.ID, &item.Date, &item.Kind, &item.Description); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func BankReconciliations(c *sql.DB) ([]BankReconciliationRecord, error) {
	rows, err := c.Query(`SELECT b.as_of,b.statement_balance,b.book_balance,b.cleared_balance
FROM bank_reconciliations b WHERE NOT EXISTS (SELECT 1 FROM trash_items t
WHERE t.record_type='bank_reconciliation' AND t.record_id=b.as_of) ORDER BY b.as_of DESC LIMIT 10000`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []BankReconciliationRecord{}
	for rows.Next() {
		var row BankReconciliationRecord
		if err = rows.Scan(&row.AsOf, &row.Statement, &row.Book, &row.Cleared); err != nil {
			return nil, err
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

func PreviewBank(c *sql.DB, asOf string, statement int64) (BankReconciliation, error) {
	p := BankReconciliation{AsOf: asOf, Statement: statement, Entries: []BankEntry{}}
	if !validDate(asOf) || statement < -safe || statement > safe {
		return p, errors.New("Tanggal/saldo rekening koran tidak valid")
	}
	rows, e := c.Query(`SELECT e.id,j.transaction_date,j.description,e.debit,e.credit,CASE WHEN b.cleared_date<=? THEN 1 ELSE 0 END FROM journal_entries e JOIN accounts a ON a.id=e.account_id JOIN journals j ON j.id=e.journal_id LEFT JOIN bank_clearings b ON b.entry_id=e.id WHERE a.code='1102' AND j.transaction_date<=? AND NOT EXISTS (SELECT 1 FROM trash_journal_links x WHERE x.journal_id=j.id)
ORDER BY j.transaction_date,j.id,e.rowid LIMIT 10001`, asOf, asOf)
	if e != nil {
		return p, e
	}
	defer rows.Close()
	for rows.Next() {
		var r BankEntry
		var clear int
		if e = rows.Scan(&r.EntryID, &r.Date, &r.Description, &r.Debit, &r.Credit, &clear); e != nil {
			return p, e
		}
		r.Cleared = clear == 1
		p.Book += r.Debit - r.Credit
		if r.Cleared {
			p.Cleared += r.Debit - r.Credit
		}
		p.Entries = append(p.Entries, r)
	}
	if e = rows.Err(); e != nil {
		return p, e
	}
	if len(p.Entries) > 10000 {
		return BankReconciliation{}, errors.New("Terlalu banyak transaksi bank")
	}
	p.Difference = p.Statement - p.Cleared
	b, _ := json.Marshal(p)
	hash := sha256.Sum256(b)
	p.Fingerprint = hex.EncodeToString(hash[:])
	return p, nil
}
func ClearBank(c *sql.DB, entryID, date string, cleared bool) (any, error) {
	if entryID == "" || !validDate(date) {
		return nil, errors.New("Entri/tanggal kliring tidak valid")
	}
	var posted string
	e := c.QueryRow(`SELECT j.transaction_date FROM journal_entries e JOIN journals j ON j.id=e.journal_id JOIN accounts a ON a.id=e.account_id WHERE e.id=? AND a.code='1102' AND NOT EXISTS (SELECT 1 FROM trash_journal_links x WHERE x.journal_id=j.id)`, entryID).Scan(&posted)
	if e != nil {
		return nil, errors.New("Entri bank tidak ditemukan")
	}
	if date < posted {
		return nil, errors.New("Kliring tidak boleh sebelum transaksi")
	}
	var locked int
	if e = c.QueryRow(`SELECT count(*) FROM bank_reconciliations b WHERE b.as_of>=?
AND NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='bank_reconciliation' AND t.record_id=b.as_of)`, posted).Scan(&locked); e != nil {
		return nil, e
	}
	if locked > 0 {
		return nil, errors.New("Rekonsiliasi sebelumnya sudah disimpan; kliring terkunci")
	}
	if cleared {
		_, e = c.Exec("INSERT INTO bank_clearings(entry_id,cleared_date) VALUES(?,?) ON CONFLICT(entry_id) DO UPDATE SET cleared_date=excluded.cleared_date", entryID, date)
	} else {
		_, e = c.Exec("DELETE FROM bank_clearings WHERE entry_id=?", entryID)
	}
	return map[string]any{"entry_id": entryID, "cleared": cleared}, e
}
func PostBank(c *sql.DB, asOf string, statement int64, fingerprint string) (any, error) {
	p, e := PreviewBank(c, asOf, statement)
	if e != nil {
		return nil, e
	}
	if fingerprint == "" || fingerprint != p.Fingerprint {
		return nil, errors.New("Pratinjau bank berubah; hitung ulang")
	}
	if p.Difference != 0 {
		return nil, errors.New("Saldo koran dan entri bank terkliring belum sama")
	}
	var trashed int
	if e = c.QueryRow("SELECT count(*) FROM trash_items WHERE record_type='bank_reconciliation' AND record_id=?", asOf).Scan(&trashed); e != nil {
		return nil, e
	}
	if trashed > 0 {
		return nil, errors.New("Rekonsiliasi periode ini berada di Sampah; pulihkan atau hapus permanen dahulu")
	}
	key := "reconcile:" + asOf
	_, e = c.Exec("INSERT INTO bank_reconciliations(as_of,statement_balance,book_balance,cleared_balance,posting_key,created_at) VALUES(?,?,?,?,?,?)", asOf, statement, p.Book, p.Cleared, key, time.Now().UTC().Format(time.RFC3339Nano))
	if e != nil {
		return nil, e
	}
	return map[string]any{"as_of": asOf, "posting_key": key}, nil
}
func PostPetty(c *sql.DB, kind, date, description, sourceID, expenseID, key string, amount int64) (any, error) {
	description = strings.TrimSpace(description)
	if (kind != "FUND" && kind != "REFILL" && kind != "EXPENSE") || !validDate(date) || description == "" || len([]rune(description)) > 400 || amount <= 0 || amount > safe || !validKey(key) {
		return nil, errors.New("Transaksi kas kecil tidak valid")
	}
	petty, e := accountByCode(c, "1103")
	if e != nil {
		return nil, errors.New("Buat dan aktifkan akun aset 1103 Kas Kecil terlebih dahulu")
	}
	var lines []models.CreateEntry
	if kind == "EXPENSE" {
		var category string
		var active int
		if e = c.QueryRow("SELECT category,is_active FROM accounts WHERE id=?", expenseID).Scan(&category, &active); e != nil || category != "EXPENSE" || active != 1 {
			return nil, errors.New("Pilih akun beban aktif")
		}
		// Reject overdraft based on ledger balance at the posting date.
		rows, err := Balances(c, "", date)
		if err != nil {
			return nil, err
		}
		var available int64
		for _, r := range rows {
			if r.AccountID == petty {
				available = r.Balance
			}
		}
		if available < amount {
			return nil, errors.New("Saldo kas kecil tidak cukup")
		}
		lines = []models.CreateEntry{{AccountID: expenseID, Debit: amount}, {AccountID: petty, Credit: amount}}
	} else {
		var code string
		var active int
		if e = c.QueryRow("SELECT code,is_active FROM accounts WHERE id=?", sourceID).Scan(&code, &active); e != nil || active != 1 || (code != "1101" && code != "1102") {
			return nil, errors.New("Sumber dana harus kas/bank bawaan aktif")
		}
		lines = []models.CreateEntry{{AccountID: petty, Debit: amount}, {AccountID: sourceID, Credit: amount}}
	}
	id := uuid.NewString()
	j, e := createJournalTagged(c, date, description, lines, "", "", func(tx *sql.Tx, j models.Journal) error {
		_, err := tx.Exec("INSERT INTO petty_cash_events(id,journal_id,kind,posting_key) VALUES(?,?,?,?)", id, j.ID, kind, "petty:"+key)
		return err
	})
	if e != nil {
		return nil, e
	}
	return map[string]string{"journal_id": j.ID, "kind": kind}, nil
}

package services

import (
	"database/sql"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
)

const trashDaySeconds int64 = 24 * 60 * 60

type TrashEntry struct {
	ID          string `json:"id"`
	RecordType  string `json:"record_type"`
	RecordID    string `json:"record_id"`
	Label       string `json:"label"`
	Description string `json:"description"`
	TrashedAt   int64  `json:"trashed_at"`
	PurgeAt     int64  `json:"purge_at"`
}

type TrashList struct {
	Items         []TrashEntry `json:"items"`
	RetentionDays int          `json:"retention_days"`
}

type queryRower interface {
	QueryRow(query string, args ...any) *sql.Row
}

func validTrashRetention(days int) bool {
	return days == 3 || days == 7 || days == 15 || days == 30
}

func trashRetentionDays(q queryRower) (int, error) {
	var days int
	if err := q.QueryRow("SELECT retention_days FROM trash_settings WHERE id=1").Scan(&days); err != nil {
		return 0, err
	}
	if !validTrashRetention(days) {
		return 0, errors.New("Pengaturan masa simpan Sampah tidak valid")
	}
	return days, nil
}

func GetTrashSettings(c *sql.DB) (map[string]int, error) {
	days, err := trashRetentionDays(c)
	if err != nil {
		return nil, err
	}
	return map[string]int{"retention_days": days}, nil
}

func SetTrashRetention(c *sql.DB, days int) (map[string]int, error) {
	if !validTrashRetention(days) {
		return nil, errors.New("Masa simpan harus 3, 7, 15, atau 30 hari")
	}
	if _, err := c.Exec("UPDATE trash_settings SET retention_days=? WHERE id=1", days); err != nil {
		return nil, err
	}
	return map[string]int{"retention_days": days}, nil
}

func ListTrash(c *sql.DB) (TrashList, error) {
	out := TrashList{Items: []TrashEntry{}}
	if err := PurgeExpiredTrash(c); err != nil {
		return out, err
	}
	days, err := trashRetentionDays(c)
	if err != nil {
		return out, err
	}
	out.RetentionDays = days
	rows, err := c.Query("SELECT id,record_type,record_id,label,description,trashed_at,purge_at FROM trash_items ORDER BY trashed_at DESC,id DESC LIMIT 10001")
	if err != nil {
		return out, err
	}
	defer rows.Close()
	for rows.Next() {
		var item TrashEntry
		if err = rows.Scan(&item.ID, &item.RecordType, &item.RecordID, &item.Label, &item.Description, &item.TrashedAt, &item.PurgeAt); err != nil {
			return out, err
		}
		out.Items = append(out.Items, item)
	}
	if err = rows.Err(); err != nil {
		return out, err
	}
	if len(out.Items) > 10000 {
		return TrashList{}, errors.New("Sampah berisi terlalu banyak catatan untuk ditampilkan")
	}
	return out, nil
}

func firstString(q queryRower, query string, args ...any) (string, error) {
	var value string
	err := q.QueryRow(query, args...).Scan(&value)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return value, err
}

func stringsFrom(tx *sql.Tx, query string, args ...any) ([]string, error) {
	rows, err := tx.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []string{}
	for rows.Next() {
		var value string
		if err = rows.Scan(&value); err != nil {
			return nil, err
		}
		out = append(out, value)
	}
	return out, rows.Err()
}

// A journal created by a domain workflow is trashed with its subledger root so
// the ledger and the operational record can never disagree.
func canonicalTrashIdentity(tx *sql.Tx, recordType, recordID string) (string, string, error) {
	if recordType != "journal" {
		return recordType, recordID, nil
	}
	var exists int
	if err := tx.QueryRow("SELECT count(*) FROM journals WHERE id=?", recordID).Scan(&exists); err != nil {
		return "", "", err
	}
	if exists == 0 {
		return "", "", errors.New("Jurnal tidak ditemukan")
	}
	var protected int
	if err := tx.QueryRow("SELECT count(*) FROM period_closures WHERE journal_id=?", recordID).Scan(&protected); err != nil {
		return "", "", err
	}
	if protected > 0 {
		return "", "", errors.New("Jurnal penutupan periode tidak dapat dipindahkan ke Sampah")
	}
	var tag string
	if err := tx.QueryRow("SELECT COALESCE(kind,'') FROM journal_tags WHERE journal_id=?", recordID).Scan(&tag); err != nil && !errors.Is(err, sql.ErrNoRows) {
		return "", "", err
	}
	if tag == "CLOSING" {
		return "", "", errors.New("Jurnal penutupan periode tidak dapat dipindahkan ke Sampah")
	}
	var openingCount int
	if err := tx.QueryRow("SELECT count(*) FROM app_settings WHERE key LIKE 'fiscal.opening.posted.%' AND value=?", recordID).Scan(&openingCount); err != nil {
		return "", "", err
	}
	if openingCount > 0 {
		return "", "", errors.New("Jurnal saldo awal yang sudah diposting tidak dapat dipindahkan ke Sampah")
	}

	checks := []struct {
		typeName string
		query    string
	}{{"open_item", "SELECT id FROM open_items WHERE origin_journal_id=?"},
		{"open_item", "SELECT item_id FROM open_item_payments WHERE journal_id=?"},
		{"payroll_run", "SELECT id FROM payroll_runs WHERE journal_id=?"},
		{"inventory_item", "SELECT item_id FROM inventory_movements WHERE journal_id=?"},
		{"fixed_asset", "SELECT id FROM fixed_assets WHERE acquisition_journal_id=?"},
		{"fixed_asset", "SELECT asset_id FROM depreciation_postings WHERE journal_id=?"},
		{"umkm_turnover", "SELECT id FROM umkm_turnover WHERE journal_id=?"},
		{"petty_cash_event", "SELECT id FROM petty_cash_events WHERE journal_id=?"}}
	for _, check := range checks {
		id, err := firstString(tx, check.query, recordID)
		if err != nil {
			return "", "", err
		}
		if id != "" {
			if check.typeName == "open_item" {
				// The originating invoice and every partial payment share one trash item.
				origin, err := firstString(tx, "SELECT id FROM open_items WHERE origin_journal_id=?", recordID)
				if err != nil {
					return "", "", err
				}
				if origin != "" {
					id = origin
				}
			}
			return check.typeName, id, nil
		}
	}
	return recordType, recordID, nil
}

func loadTrashRecord(tx *sql.Tx, recordType, recordID string) (TrashEntry, []string, error) {
	item := TrashEntry{RecordType: recordType, RecordID: recordID}
	var journals []string
	var err error
	switch recordType {
	case "journal":
		var reference, date, description string
		err = tx.QueryRow("SELECT reference_no,transaction_date,description FROM journals WHERE id=?", recordID).Scan(&reference, &date, &description)
		item.Label = strings.TrimSpace(reference + " · " + description)
		item.Description = date
		journals = []string{recordID}
	case "open_item":
		var kind, party, due, originDate, description, originID string
		var amount, settled int64
		err = tx.QueryRow(`SELECT i.kind,i.party,i.due_date,i.amount,i.settled,i.origin_journal_id,j.transaction_date,j.description
FROM open_items i JOIN journals j ON j.id=i.origin_journal_id WHERE i.id=?`, recordID).Scan(&kind, &party, &due, &amount, &settled, &originID, &originDate, &description)
		if err == nil {
			if kind == "AR" {
				item.Label = "Invoice / piutang · " + party
			} else {
				item.Label = "Tagihan / utang · " + party
			}
			item.Description = fmt.Sprintf("%s · %s · jatuh tempo %s · total Rp%d · dibayar Rp%d", originDate, description, due, amount, settled)
			journals = append(journals, originID)
			var payments []string
			payments, err = stringsFrom(tx, "SELECT journal_id FROM open_item_payments WHERE item_id=? ORDER BY paid_date,journal_id", recordID)
			journals = append(journals, payments...)
		}
	case "payroll_run":
		var name, month, journalID string
		var net int64
		err = tx.QueryRow(`SELECT e.name,p.month,p.net_pay,p.journal_id FROM payroll_runs p JOIN employees e ON e.id=p.employee_id WHERE p.id=?`, recordID).Scan(&name, &month, &net, &journalID)
		if err == nil {
			item.Label = fmt.Sprintf("Gaji · %s · %s", name, month)
			item.Description = fmt.Sprintf("Gaji bersih Rp%d · jurnal dan detail PPh 21 terkait ikut dipindahkan", net)
			journals = []string{journalID}
		}
	case "inventory_item":
		var sku, name string
		var quantity, totalCost int64
		err = tx.QueryRow("SELECT sku,name,quantity,total_cost FROM inventory_items WHERE id=?", recordID).Scan(&sku, &name, &quantity, &totalCost)
		if err == nil {
			item.Label = fmt.Sprintf("Stok · %s · %s", sku, name)
			item.Description = fmt.Sprintf("%d unit · nilai stok Rp%d · seluruh mutasi dan jurnal produk ikut dipindahkan", quantity, totalCost)
			journals, err = stringsFrom(tx, "SELECT journal_id FROM inventory_movements WHERE item_id=? ORDER BY transaction_date,journal_id", recordID)
		}
	case "fixed_asset":
		var name, acquired, acquisitionJournal string
		var cost int64
		var months int
		err = tx.QueryRow("SELECT name,acquired_date,cost,posted_months,acquisition_journal_id FROM fixed_assets WHERE id=?", recordID).Scan(&name, &acquired, &cost, &months, &acquisitionJournal)
		if err == nil {
			item.Label = "Aset tetap · " + name
			item.Description = fmt.Sprintf("Dibeli %s · biaya Rp%d · %d pencatatan penyusutan; semua jurnal aset ikut dipindahkan", acquired, cost, months)
			journals = append(journals, acquisitionJournal)
			var depreciation []string
			depreciation, err = stringsFrom(tx, "SELECT journal_id FROM depreciation_postings WHERE asset_id=? ORDER BY month,journal_id", recordID)
			journals = append(journals, depreciation...)
		}
	case "umkm_turnover":
		var month string
		var turnover, tax int64
		var journalID sql.NullString
		err = tx.QueryRow("SELECT month,turnover,tax, journal_id FROM umkm_turnover WHERE id=?", recordID).Scan(&month, &turnover, &tax, &journalID)
		if err == nil {
			item.Label = "Pajak UMKM · " + month
			item.Description = fmt.Sprintf("Omzet Rp%d · PPh final Rp%d", turnover, tax)
			if journalID.Valid && journalID.String != "" {
				journals = []string{journalID.String}
			}
		}
	case "employee":
		var name string
		var active int
		err = tx.QueryRow("SELECT name,is_active FROM employees WHERE id=?", recordID).Scan(&name, &active)
		if err == nil {
			var payrollCount int
			err = tx.QueryRow("SELECT count(*) FROM payroll_runs WHERE employee_id=?", recordID).Scan(&payrollCount)
			if err == nil {
				item.Label = "Karyawan · " + name
				state := "aktif"
				if active != 1 {
					state = "nonaktif"
				}
				item.Description = fmt.Sprintf("Status %s · %d catatan gaji dan jurnal pajak terkait ikut dipindahkan", state, payrollCount)
				journals, err = stringsFrom(tx, "SELECT journal_id FROM payroll_runs WHERE employee_id=? ORDER BY month,journal_id", recordID)
			}
		}
	case "bank_reconciliation":
		var asOf string
		var statement int64
		err = tx.QueryRow("SELECT as_of,statement_balance FROM bank_reconciliations WHERE as_of=?", recordID).Scan(&asOf, &statement)
		if err == nil {
			item.Label = "Rekonsiliasi bank · " + asOf
			item.Description = fmt.Sprintf("Saldo rekening koran Rp%d · jurnal pembukuan tidak dihapus", statement)
		}
	case "budget":
		parts := strings.SplitN(recordID, "|", 2)
		if len(parts) != 2 || parts[0] == "" || budgetMonth(parts[1]) != nil {
			err = errors.New("ID anggaran tidak valid")
			break
		}
		var name string
		var amount int64
		err = tx.QueryRow("SELECT a.name,b.amount FROM budgets b JOIN accounts a ON a.id=b.account_id WHERE b.account_id=? AND b.month=?", parts[0], parts[1]).Scan(&name, &amount)
		if err == nil {
			item.Label = fmt.Sprintf("Anggaran · %s · %s", name, parts[1])
			item.Description = fmt.Sprintf("Target Rp%d", amount)
		}
	case "petty_cash_event":
		var kind, journalID, date, description string
		err = tx.QueryRow(`SELECT p.kind,p.journal_id,j.transaction_date,j.description FROM petty_cash_events p JOIN journals j ON j.id=p.journal_id WHERE p.id=?`, recordID).Scan(&kind, &journalID, &date, &description)
		if err == nil {
			item.Label = "Kas kecil · " + description
			item.Description = fmt.Sprintf("%s · jenis %s", date, kind)
			journals = []string{journalID}
		}
	default:
		err = errors.New("Jenis catatan ini tidak dapat dipindahkan ke Sampah")
	}
	if errors.Is(err, sql.ErrNoRows) {
		return TrashEntry{}, nil, errors.New("Catatan yang dipilih tidak ditemukan")
	}
	if err != nil {
		return TrashEntry{}, nil, err
	}
	journals = uniqueStrings(journals)
	return item, journals, nil
}

func uniqueStrings(values []string) []string {
	seen := make(map[string]bool, len(values))
	out := make([]string, 0, len(values))
	for _, value := range values {
		if value != "" && !seen[value] {
			seen[value] = true
			out = append(out, value)
		}
	}
	sort.Strings(out)
	return out
}

func validateTrashJournals(tx *sql.Tx, journalIDs []string) error {
	for _, journalID := range journalIDs {
		var date string
		if err := tx.QueryRow("SELECT transaction_date FROM journals WHERE id=?", journalID).Scan(&date); err != nil {
			return errors.New("Jurnal terkait tidak ditemukan")
		}
		if !validDate(date) {
			return errors.New("Tanggal jurnal terkait tidak valid")
		}
		var locked int
		if err := tx.QueryRow("SELECT count(*) FROM period_closures WHERE period>=?", date[:7]).Scan(&locked); err != nil {
			return err
		}
		if locked > 0 {
			return errors.New("Catatan pada periode yang sudah ditutup tidak dapat dipindahkan ke Sampah")
		}
		if err := tx.QueryRow("SELECT count(*) FROM app_settings WHERE key LIKE 'fiscal.opening.posted.%' AND value=?", journalID).Scan(&locked); err != nil {
			return err
		}
		if locked > 0 {
			return errors.New("Jurnal saldo awal yang sudah diposting tidak dapat dipindahkan ke Sampah")
		}
		var tag string
		if err := tx.QueryRow("SELECT COALESCE(kind,'') FROM journal_tags WHERE journal_id=?", journalID).Scan(&tag); err != nil && !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		if tag == "CLOSING" {
			return errors.New("Jurnal penutupan periode tidak dapat dipindahkan ke Sampah")
		}
		var hasBankEntry int
		if err := tx.QueryRow(`SELECT count(*) FROM journal_entries e JOIN accounts a ON a.id=e.account_id WHERE e.journal_id=? AND a.code='1102'`, journalID).Scan(&hasBankEntry); err != nil {
			return err
		}
		if hasBankEntry > 0 {
			if err := tx.QueryRow(`SELECT count(*) FROM bank_reconciliations b WHERE b.as_of>=?
AND NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='bank_reconciliation' AND t.record_id=b.as_of)`, date).Scan(&locked); err != nil {
				return err
			}
			if locked > 0 {
				return errors.New("Transaksi bank yang sudah direkonsiliasi tidak dapat dipindahkan ke Sampah")
			}
		}
	}
	return nil
}

func MoveToTrash(c *sql.DB, requestedType, requestedID string) (TrashEntry, error) {
	requestedType = strings.TrimSpace(requestedType)
	requestedID = strings.TrimSpace(requestedID)
	if requestedType == "" || requestedID == "" || len(requestedType) > 40 || len(requestedID) > 200 {
		return TrashEntry{}, errors.New("Jenis/ID catatan tidak valid")
	}
	tx, err := c.Begin()
	if err != nil {
		return TrashEntry{}, err
	}
	defer tx.Rollback()
	recordType, recordID, err := canonicalTrashIdentity(tx, requestedType, requestedID)
	if err != nil {
		return TrashEntry{}, err
	}
	item, journalIDs, err := loadTrashRecord(tx, recordType, recordID)
	if err != nil {
		return TrashEntry{}, err
	}
	var duplicate int
	if err = tx.QueryRow("SELECT count(*) FROM trash_items WHERE record_type=? AND record_id=?", recordType, recordID).Scan(&duplicate); err != nil {
		return TrashEntry{}, err
	}
	if duplicate > 0 {
		return TrashEntry{}, errors.New("Catatan ini sudah berada di Sampah")
	}
	for _, journalID := range journalIDs {
		if err = tx.QueryRow("SELECT count(*) FROM trash_journal_links WHERE journal_id=?", journalID).Scan(&duplicate); err != nil {
			return TrashEntry{}, err
		}
		if duplicate > 0 {
			return TrashEntry{}, errors.New("Jurnal terkait sudah berada di Sampah; pulihkan atau hapus permanen catatan tersebut dahulu")
		}
	}
	if err = validateTrashJournals(tx, journalIDs); err != nil {
		return TrashEntry{}, err
	}
	if err = guardShopTrash(tx, recordType, recordID, journalIDs); err != nil {
		return TrashEntry{}, err
	}
	days, err := trashRetentionDays(tx)
	if err != nil {
		return TrashEntry{}, err
	}
	now := time.Now().UTC().Unix()
	item.ID = uuid.NewString()
	item.TrashedAt = now
	item.PurgeAt = now + int64(days)*trashDaySeconds
	if _, err = tx.Exec(`INSERT INTO trash_items(id,record_type,record_id,label,description,trashed_at,purge_at) VALUES(?,?,?,?,?,?,?)`, item.ID, item.RecordType, item.RecordID, item.Label, item.Description, item.TrashedAt, item.PurgeAt); err != nil {
		return TrashEntry{}, err
	}
	for _, journalID := range journalIDs {
		if _, err = tx.Exec("INSERT INTO trash_journal_links(item_id,journal_id) VALUES(?,?)", item.ID, journalID); err != nil {
			return TrashEntry{}, err
		}
	}
	if err = tx.Commit(); err != nil {
		return TrashEntry{}, err
	}
	return item, nil
}

func RestoreTrash(c *sql.DB, id string) error {
	if strings.TrimSpace(id) == "" {
		return errors.New("ID Sampah tidak valid")
	}
	tx, err := c.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = purgeExpiredTx(tx, time.Now().UTC().Unix()); err != nil {
		return err
	}
	var exists int
	if err = tx.QueryRow("SELECT count(*) FROM trash_items WHERE id=?", id).Scan(&exists); err != nil {
		return err
	}
	if exists == 0 {
		return errors.New("Catatan tidak ditemukan di Sampah; masa simpannya mungkin telah berakhir")
	}
	journalIDs, err := stringsFrom(tx, "SELECT journal_id FROM trash_journal_links WHERE item_id=? ORDER BY journal_id", id)
	if err != nil {
		return err
	}
	if err = validateTrashJournals(tx, journalIDs); err != nil {
		return fmt.Errorf("catatan tidak dapat dipulihkan: %w", err)
	}
	if _, err = tx.Exec("DELETE FROM trash_items WHERE id=?", id); err != nil {
		return err
	}
	return tx.Commit()
}

func DeleteTrashItem(c *sql.DB, id string) error {
	if strings.TrimSpace(id) == "" {
		return errors.New("ID Sampah tidak valid")
	}
	tx, err := c.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = purgeExpiredTx(tx, time.Now().UTC().Unix()); err != nil {
		return err
	}
	if err = purgeTrashItemTx(tx, id); err != nil {
		return err
	}
	return tx.Commit()
}

func EmptyTrash(c *sql.DB) (int, error) {
	tx, err := c.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	ids, err := stringsFrom(tx, "SELECT id FROM trash_items ORDER BY trashed_at,id")
	if err != nil {
		return 0, err
	}
	for _, id := range ids {
		if err = purgeTrashItemTx(tx, id); err != nil {
			return 0, err
		}
	}
	if err = tx.Commit(); err != nil {
		return 0, err
	}
	return len(ids), nil
}

func PurgeExpiredTrash(c *sql.DB) error {
	tx, err := c.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = purgeExpiredTx(tx, time.Now().UTC().Unix()); err != nil {
		return err
	}
	return tx.Commit()
}

func purgeExpiredTx(tx *sql.Tx, now int64) (int, error) {
	ids, err := stringsFrom(tx, "SELECT id FROM trash_items WHERE purge_at<=? ORDER BY purge_at,id", now)
	if err != nil {
		return 0, err
	}
	for _, id := range ids {
		if err = purgeTrashItemTx(tx, id); err != nil {
			return 0, err
		}
	}
	return len(ids), nil
}

func purgeTrashItemTx(tx *sql.Tx, id string) error {
	var recordType, recordID string
	if err := tx.QueryRow("SELECT record_type,record_id FROM trash_items WHERE id=?", id).Scan(&recordType, &recordID); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil
		}
		return err
	}
	journalIDs, err := stringsFrom(tx, "SELECT journal_id FROM trash_journal_links WHERE item_id=? ORDER BY journal_id", id)
	if err != nil {
		return err
	}
	// Release journal FKs only after the accounting subledger children below have
	// been removed, and keep the entire operation inside one SQLite transaction.
	if _, err = tx.Exec("DELETE FROM trash_journal_links WHERE item_id=?", id); err != nil {
		return err
	}
	switch recordType {
	case "journal":
	case "open_item":
		if _, err = tx.Exec("DELETE FROM open_item_payments WHERE item_id=?", recordID); err == nil {
			_, err = tx.Exec("DELETE FROM open_items WHERE id=?", recordID)
		}
	case "payroll_run":
		if _, err = tx.Exec("DELETE FROM payroll_tax_details WHERE payroll_id=?", recordID); err == nil {
			_, err = tx.Exec("DELETE FROM payroll_tax_adjustments WHERE payroll_id=?", recordID)
		}
		if err == nil {
			_, err = tx.Exec("DELETE FROM payroll_runs WHERE id=?", recordID)
		}
	case "inventory_item":
		if _, err = tx.Exec("DELETE FROM inventory_layers WHERE item_id=?", recordID); err == nil {
			_, err = tx.Exec("DELETE FROM inventory_movements WHERE item_id=?", recordID)
		}
		if err == nil {
			_, err = tx.Exec("DELETE FROM inventory_items WHERE id=?", recordID)
		}
	case "fixed_asset":
		if _, err = tx.Exec("DELETE FROM depreciation_postings WHERE asset_id=?", recordID); err == nil {
			_, err = tx.Exec("DELETE FROM fixed_assets WHERE id=?", recordID)
		}
	case "umkm_turnover":
		_, err = tx.Exec("DELETE FROM umkm_turnover WHERE id=?", recordID)
	case "employee":
		if _, err = tx.Exec("DELETE FROM payroll_tax_details WHERE payroll_id IN (SELECT id FROM payroll_runs WHERE employee_id=?)", recordID); err == nil {
			_, err = tx.Exec("DELETE FROM payroll_tax_adjustments WHERE payroll_id IN (SELECT id FROM payroll_runs WHERE employee_id=?)", recordID)
		}
		if err == nil {
			_, err = tx.Exec("DELETE FROM payroll_runs WHERE employee_id=?", recordID)
		}
		if err == nil {
			_, err = tx.Exec("DELETE FROM employee_tax_profiles WHERE employee_id=?", recordID)
		}
		if err == nil {
			_, err = tx.Exec("DELETE FROM employee_tax_year_profiles WHERE employee_id=?", recordID)
		}
		if err == nil {
			_, err = tx.Exec("DELETE FROM employees WHERE id=?", recordID)
		}
	case "bank_reconciliation":
		_, err = tx.Exec("DELETE FROM bank_reconciliations WHERE as_of=?", recordID)
	case "budget":
		parts := strings.SplitN(recordID, "|", 2)
		if len(parts) != 2 {
			err = errors.New("ID anggaran pada Sampah rusak")
		} else {
			_, err = tx.Exec("DELETE FROM budgets WHERE account_id=? AND month=?", parts[0], parts[1])
		}
	case "petty_cash_event":
		_, err = tx.Exec("DELETE FROM petty_cash_events WHERE id=?", recordID)
	default:
		err = fmt.Errorf("jenis catatan Sampah tidak dikenal: %s", recordType)
	}
	if err != nil {
		return fmt.Errorf("hapus catatan %s: %w", recordType, err)
	}
	for _, journalID := range journalIDs {
		if _, err = tx.Exec("DELETE FROM bank_clearings WHERE entry_id IN (SELECT id FROM journal_entries WHERE journal_id=?)", journalID); err != nil {
			return err
		}
		if _, err = tx.Exec("DELETE FROM journal_tags WHERE journal_id=?", journalID); err != nil {
			return err
		}
		if _, err = tx.Exec("DELETE FROM journal_entries WHERE journal_id=?", journalID); err != nil {
			return err
		}
		if _, err = tx.Exec("DELETE FROM journals WHERE id=?", journalID); err != nil {
			return err
		}
	}
	_, err = tx.Exec("DELETE FROM trash_items WHERE id=?", id)
	return err
}

// guardShopTrash keeps the cashier's audit trail intact: sale journals and products that sell from a stock
// item cannot go to Trash. Cashier sales are voided, and products are archived instead.
func guardShopTrash(tx *sql.Tx, recordType, recordID string, journalIDs []string) error {
	for _, journalID := range journalIDs {
		var n int
		if err := tx.QueryRow("SELECT count(*) FROM shop_sales WHERE journal_id=? OR void_journal_id=?", journalID, journalID).Scan(&n); err != nil {
			return err
		}
		if n > 0 {
			return errors.New("Jurnal penjualan kasir tidak dapat dipindahkan ke Sampah; gunakan Batalkan transaksi di Riwayat kasir")
		}
	}
	if recordType == "inventory_item" {
		var n int
		if err := tx.QueryRow("SELECT count(*) FROM shop_products WHERE inventory_item_id=?", recordID).Scan(&n); err != nil {
			return err
		}
		if n > 0 {
			return errors.New("Stok produk kasir tidak dapat dipindahkan ke Sampah; arsipkan produknya saja")
		}
	}
	return nil
}

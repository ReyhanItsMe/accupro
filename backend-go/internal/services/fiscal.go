package services

import (
	"accupro/backend/internal/models"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strconv"
)

const fiscalStartMonthSetting = "fiscal.start_month"

type OpeningBalanceInput struct {
	AccountID string `json:"account_id"`
	Debit     int64  `json:"debit"`
	Credit    int64  `json:"credit"`
}

type OpeningBalanceLine struct {
	AccountID string `json:"account_id"`
	Code      string `json:"code"`
	Name      string `json:"name"`
	Category  string `json:"category"`
	IsActive  bool   `json:"is_active"`
	Debit     int64  `json:"debit"`
	Credit    int64  `json:"credit"`
}

type storedOpeningBalanceLine struct {
	AccountID string `json:"account_id"`
	Debit     int64  `json:"debit"`
	Credit    int64  `json:"credit"`
}

type OpeningBalanceData struct {
	FiscalYear  int                  `json:"fiscal_year"`
	StartMonth  int                  `json:"start_month"`
	PostingDate string               `json:"posting_date"`
	Lines       []OpeningBalanceLine `json:"lines"`
	TotalDebit  int64                `json:"total_debit"`
	TotalCredit int64                `json:"total_credit"`
	Posted      bool                 `json:"posted"`
	JournalID   string               `json:"journal_id,omitempty"`
}

func fiscalYearKey(year int) bool { return year >= 1900 && year <= 2199 }
func fiscalOpeningKey(kind string, year int) string {
	return fmt.Sprintf("fiscal.opening.%s.%04d", kind, year)
}

type fiscalQueryer interface {
	QueryRow(query string, args ...any) *sql.Row
}

func readAppSetting(c fiscalQueryer, key string) (string, bool, error) {
	var value string
	err := c.QueryRow("SELECT value FROM app_settings WHERE key=?", key).Scan(&value)
	if errors.Is(err, sql.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return value, true, nil
}

func fiscalStartMonth(c fiscalQueryer) (int, error) {
	value, ok, err := readAppSetting(c, fiscalStartMonthSetting)
	if err != nil || !ok {
		return 1, err
	}
	month, err := strconv.Atoi(value)
	if err != nil || month < 1 || month > 12 {
		return 0, errors.New("Pengaturan awal tahun fiskal di SQLite tidak valid")
	}
	return month, nil
}

func fiscalStartLocked(c fiscalQueryer) (bool, error) {
	var posted int
	if err := c.QueryRow("SELECT count(*) FROM app_settings WHERE key LIKE 'fiscal.opening.posted.%'").Scan(&posted); err != nil {
		return false, err
	}
	return posted > 0, nil
}

func GetFiscalSettings(c *sql.DB) (map[string]any, error) {
	month, err := fiscalStartMonth(c)
	if err != nil {
		return nil, err
	}
	locked, err := fiscalStartLocked(c)
	if err != nil {
		return nil, err
	}
	return map[string]any{"start_month": month, "locked": locked}, nil
}

func SetFiscalStartMonth(c *sql.DB, month int) (map[string]any, error) {
	if month < 1 || month > 12 {
		return nil, errors.New("Awal tahun fiskal harus berada pada bulan 1–12")
	}
	tx, err := c.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	current, err := fiscalStartMonth(tx)
	if err != nil {
		return nil, err
	}
	locked, err := fiscalStartLocked(tx)
	if err != nil {
		return nil, err
	}
	if current != month && locked {
		return nil, errors.New("Awal tahun fiskal tidak dapat diubah setelah saldo awal pernah diposting")
	}
	if _, err = tx.Exec("INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", fiscalStartMonthSetting, strconv.Itoa(month)); err != nil {
		return nil, err
	}
	if err = tx.Commit(); err != nil {
		return nil, err
	}
	return map[string]any{"start_month": month, "locked": locked}, nil
}

func normalizeOpeningBalances(c fiscalQueryer, year int, lines []OpeningBalanceInput) ([]OpeningBalanceLine, int64, int64, error) {
	if !fiscalYearKey(year) || len(lines) > 100 {
		return nil, 0, 0, errors.New("Tahun atau jumlah baris saldo awal tidak valid")
	}
	seen := map[string]bool{}
	out := make([]OpeningBalanceLine, 0, len(lines))
	var debitTotal, creditTotal int64
	for _, line := range lines {
		if line.Debit < 0 || line.Credit < 0 || line.Debit > safe || line.Credit > safe || line.Debit > 0 && line.Credit > 0 {
			return nil, 0, 0, errors.New("Setiap akun hanya boleh memiliki saldo debit atau kredit yang positif")
		}
		if line.Debit == 0 && line.Credit == 0 {
			continue
		}
		if line.AccountID == "" || seen[line.AccountID] {
			return nil, 0, 0, errors.New("Akun saldo awal kosong atau terduplikasi")
		}
		seen[line.AccountID] = true
		var code, name, category string
		var active int
		if err := c.QueryRow("SELECT code,name,category,is_active FROM accounts WHERE id=?", line.AccountID).Scan(&code, &name, &category, &active); err != nil || active != 1 {
			return nil, 0, 0, errors.New("Saldo awal hanya dapat memakai akun aktif")
		}
		if category != "ASSET" && category != "LIABILITY" && category != "EQUITY" {
			return nil, 0, 0, fmt.Errorf("Akun %s bukan akun Neraca; pendapatan dan beban tidak dapat menjadi saldo awal", code)
		}
		if debitTotal > safe-line.Debit || creditTotal > safe-line.Credit {
			return nil, 0, 0, errors.New("Total saldo awal melebihi batas aman")
		}
		debitTotal += line.Debit
		creditTotal += line.Credit
		out = append(out, OpeningBalanceLine{AccountID: line.AccountID, Code: code, Name: name, Category: category, IsActive: true, Debit: line.Debit, Credit: line.Credit})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Code < out[j].Code })
	if len(out) < 2 || debitTotal == 0 || debitTotal != creditTotal {
		return nil, debitTotal, creditTotal, errors.New("Saldo awal minimal dua akun dan total debit harus sama dengan kredit")
	}
	return out, debitTotal, creditTotal, nil
}

func SaveOpeningBalanceDraft(c *sql.DB, year int, lines []OpeningBalanceInput) (OpeningBalanceData, error) {
	var result OpeningBalanceData
	if !fiscalYearKey(year) {
		return result, errors.New("Tahun saldo awal harus antara 1900–2199")
	}
	tx, err := c.Begin()
	if err != nil {
		return result, err
	}
	defer tx.Rollback()
	_, exists, err := readAppSetting(tx, fiscalOpeningKey("posted", year))
	if err != nil {
		return result, err
	}
	if exists {
		return result, errors.New("Saldo awal tahun ini sudah diposting dan tidak dapat diubah")
	}
	normalized, debit, credit, err := normalizeOpeningBalances(tx, year, lines)
	if err != nil {
		return result, err
	}
	stored := make([]storedOpeningBalanceLine, 0, len(normalized))
	for _, line := range normalized {
		stored = append(stored, storedOpeningBalanceLine{AccountID: line.AccountID, Debit: line.Debit, Credit: line.Credit})
	}
	value, err := json.Marshal(stored)
	if err != nil {
		return result, err
	}
	if _, err = tx.Exec("INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", fiscalOpeningKey("draft", year), string(value)); err != nil {
		return result, err
	}
	month, err := fiscalStartMonth(tx)
	if err != nil {
		return result, err
	}
	if err = tx.Commit(); err != nil {
		return result, err
	}
	result = OpeningBalanceData{FiscalYear: year, StartMonth: month, PostingDate: fmt.Sprintf("%04d-%02d-01", year, month), Lines: normalized, TotalDebit: debit, TotalCredit: credit}
	return result, nil
}

func GetOpeningBalance(c *sql.DB, year int) (OpeningBalanceData, error) {
	out := OpeningBalanceData{FiscalYear: year, Lines: []OpeningBalanceLine{}}
	if !fiscalYearKey(year) {
		return out, errors.New("Tahun saldo awal harus antara 1900–2199")
	}
	month, err := fiscalStartMonth(c)
	if err != nil {
		return out, err
	}
	out.StartMonth = month
	out.PostingDate = fmt.Sprintf("%04d-%02d-01", year, month)
	value, exists, err := readAppSetting(c, fiscalOpeningKey("draft", year))
	if err != nil {
		return out, err
	}
	if exists {
		var stored []storedOpeningBalanceLine
		if err = json.Unmarshal([]byte(value), &stored); err != nil {
			return out, errors.New("Rancangan saldo awal SQLite rusak; buat kembali setelah menyimpan backup")
		}
		for _, line := range stored {
			var code, name, category string
			var active int
			if err = c.QueryRow("SELECT code,name,category,is_active FROM accounts WHERE id=?", line.AccountID).Scan(&code, &name, &category, &active); err != nil {
				return out, errors.New("Akun rancangan saldo awal tidak ditemukan")
			}
			out.Lines = append(out.Lines, OpeningBalanceLine{AccountID: line.AccountID, Code: code, Name: name, Category: category, IsActive: active == 1, Debit: line.Debit, Credit: line.Credit})
			if out.TotalDebit > safe-line.Debit || out.TotalCredit > safe-line.Credit {
				return out, errors.New("Total rancangan saldo awal melebihi batas aman")
			}
			out.TotalDebit += line.Debit
			out.TotalCredit += line.Credit
		}
	}
	posted, postedExists, err := readAppSetting(c, fiscalOpeningKey("posted", year))
	if err != nil {
		return out, err
	}
	out.Posted = postedExists
	if postedExists {
		out.JournalID = posted
	}
	return out, nil
}

func openingFingerprint(year, startMonth int, date string, lines []OpeningBalanceLine) string {
	payload, _ := json.Marshal(struct {
		Year       int                  `json:"year"`
		StartMonth int                  `json:"start_month"`
		Date       string               `json:"date"`
		Lines      []OpeningBalanceLine `json:"lines"`
	}{year, startMonth, date, lines})
	sum := sha256.Sum256(payload)
	return hex.EncodeToString(sum[:])
}

func PreviewOpeningBalance(c *sql.DB, year int) (map[string]any, error) {
	data, err := GetOpeningBalance(c, year)
	if err != nil {
		return nil, err
	}
	if data.Posted {
		return nil, errors.New("Saldo awal tahun ini sudah diposting")
	}
	inputs := make([]OpeningBalanceInput, 0, len(data.Lines))
	for _, line := range data.Lines {
		inputs = append(inputs, OpeningBalanceInput{AccountID: line.AccountID, Debit: line.Debit, Credit: line.Credit})
	}
	lines, debit, credit, err := normalizeOpeningBalances(c, year, inputs)
	if err != nil {
		return nil, err
	}
	return map[string]any{"fiscal_year": year, "start_month": data.StartMonth, "posting_date": data.PostingDate, "lines": lines, "total_debit": debit, "total_credit": credit, "fingerprint": openingFingerprint(year, data.StartMonth, data.PostingDate, lines)}, nil
}

func PostOpeningBalance(c *sql.DB, year int, fingerprint string) (map[string]string, error) {
	preview, err := PreviewOpeningBalance(c, year)
	if err != nil {
		return nil, err
	}
	currentFingerprint, ok := preview["fingerprint"].(string)
	if !ok || fingerprint == "" || fingerprint != currentFingerprint {
		return nil, errors.New("Saldo awal berubah setelah pratinjau; periksa dan hitung ulang")
	}
	lines, ok := preview["lines"].([]OpeningBalanceLine)
	if !ok {
		return nil, errors.New("Pratinjau saldo awal tidak valid")
	}
	entries := make([]models.CreateEntry, 0, len(lines))
	for _, line := range lines {
		entries = append(entries, models.CreateEntry{AccountID: line.AccountID, Debit: line.Debit, Credit: line.Credit})
	}
	date := preview["posting_date"].(string)
	postingKey := fiscalOpeningKey("posted", year)
	journal, err := createJournalTagged(c, date, fmt.Sprintf("Saldo awal tahun buku %d", year), entries, "", "", func(tx *sql.Tx, journal models.Journal) error {
		if _, alreadyPosted, checkErr := readAppSetting(tx, postingKey); checkErr != nil {
			return checkErr
		} else if alreadyPosted {
			return errors.New("Saldo awal tahun ini sudah diposting")
		}
		storedValue, hasDraft, checkErr := readAppSetting(tx, fiscalOpeningKey("draft", year))
		if checkErr != nil {
			return checkErr
		}
		if !hasDraft {
			return errors.New("Rancangan saldo awal berubah setelah pratinjau; hitung ulang")
		}
		var stored []storedOpeningBalanceLine
		if checkErr = json.Unmarshal([]byte(storedValue), &stored); checkErr != nil {
			return errors.New("Rancangan saldo awal SQLite rusak; buat kembali setelah menyimpan backup")
		}
		inputs := make([]OpeningBalanceInput, 0, len(stored))
		for _, line := range stored {
			inputs = append(inputs, OpeningBalanceInput{AccountID: line.AccountID, Debit: line.Debit, Credit: line.Credit})
		}
		currentLines, _, _, checkErr := normalizeOpeningBalances(tx, year, inputs)
		if checkErr != nil {
			return checkErr
		}
		currentMonth, checkErr := fiscalStartMonth(tx)
		if checkErr != nil {
			return checkErr
		}
		currentDate := fmt.Sprintf("%04d-%02d-01", year, currentMonth)
		if currentDate != journal.TransactionDate || openingFingerprint(year, currentMonth, currentDate, currentLines) != fingerprint {
			return errors.New("Saldo awal berubah setelah pratinjau; periksa dan hitung ulang")
		}
		_, insertErr := tx.Exec("INSERT INTO app_settings(key,value) VALUES(?,?)", postingKey, journal.ID)
		return insertErr
	})
	if err != nil {
		return nil, err
	}
	return map[string]string{"fiscal_year": strconv.Itoa(year), "journal_id": journal.ID, "reference_no": journal.ReferenceNo, "posting_date": journal.TransactionDate}, nil
}

package services

import (
	"accupro/backend/internal/models"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"github.com/google/uuid"
	"math/big"
	"strings"
	"time"
)

type FixedAsset struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Acquired     string `json:"acquired_date"`
	Cost         int64  `json:"cost"`
	Salvage      int64  `json:"salvage"`
	LifeMonths   int    `json:"life_months"`
	Method       string `json:"method"`
	AssetID      string `json:"asset_account_id"`
	AccumID      string `json:"accum_account_id"`
	ExpenseID    string `json:"expense_account_id"`
	PostedMonths int    `json:"posted_months"`
	Accumulated  int64  `json:"accumulated"`
}

func FixedAssets(c *sql.DB) ([]FixedAsset, error) {
	rows, e := c.Query(`SELECT a.id,a.name,a.acquired_date,a.cost,a.salvage,a.life_months,a.method,a.asset_account_id,a.accum_account_id,a.expense_account_id,a.posted_months,a.accumulated
FROM fixed_assets a WHERE NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='fixed_asset' AND t.record_id=a.id)
ORDER BY a.acquired_date,a.name`)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	out := []FixedAsset{}
	for rows.Next() {
		var a FixedAsset
		if e = rows.Scan(&a.ID, &a.Name, &a.Acquired, &a.Cost, &a.Salvage, &a.LifeMonths, &a.Method, &a.AssetID, &a.AccumID, &a.ExpenseID, &a.PostedMonths, &a.Accumulated); e != nil {
			return nil, e
		}
		out = append(out, a)
	}
	return out, rows.Err()
}
func CreateFixedAsset(c *sql.DB, name, date, method, assetID, accumID, expenseID, cashID, key string, cost, salvage int64, life int) (any, error) {
	name = strings.TrimSpace(name)
	if len([]rune(name)) == 0 || len([]rune(name)) > 120 || !validDate(date) || (method != "STRAIGHT_LINE" && method != "DECLINING_200") || cost <= 0 || cost > safe || salvage < 0 || salvage >= cost || life < 1 || life > 600 || !validKey(key) || assetID == accumID {
		return nil, errors.New("Detail aset tetap tidak valid")
	}
	var assetCode string
	if e := c.QueryRow("SELECT code FROM accounts WHERE id=?", assetID).Scan(&assetCode); e != nil || assetCode == "1101" || assetCode == "1102" || assetCode == "1201" {
		return nil, errors.New("Akun aset tetap harus berbeda dari kas/bank/piutang")
	}
	if e := accountCategory(c, assetID, "ASSET"); e != nil {
		return nil, e
	}
	var accumCode string
	if e := c.QueryRow("SELECT code FROM accounts WHERE id=?", accumID).Scan(&accumCode); e != nil || accumCode == "1101" || accumCode == "1102" || accumCode == "1201" {
		return nil, errors.New("Akun akumulasi harus aset kontra tersendiri")
	}
	if e := accountCategory(c, accumID, "ASSET"); e != nil {
		return nil, e
	}
	if e := accountCategory(c, expenseID, "EXPENSE"); e != nil {
		return nil, e
	}
	var normal string
	if e := c.QueryRow("SELECT normal_balance FROM accounts WHERE id=?", accumID).Scan(&normal); e != nil || normal != "CREDIT" {
		return nil, errors.New("Akun akumulasi penyusutan harus aset bersaldo normal kredit")
	}
	var code string
	var active int
	if e := c.QueryRow("SELECT code,is_active FROM accounts WHERE id=?", cashID).Scan(&code, &active); e != nil || active != 1 || (code != "1101" && code != "1102") {
		return nil, errors.New("Pembelian aset harus melalui kas/bank aktif")
	}
	id := uuid.NewString()
	lines := []models.CreateEntry{{AccountID: assetID, Debit: cost}, {AccountID: cashID, Credit: cost}}
	j, e := createJournalTagged(c, date, "Pembelian aset "+name, lines, "", "", func(tx *sql.Tx, j models.Journal) error {
		_, err := tx.Exec(`INSERT INTO fixed_assets(id,name,acquired_date,cost,salvage,life_months,method,asset_account_id,accum_account_id,expense_account_id,acquisition_journal_id,posting_key) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`, id, name, date, cost, salvage, life, method, assetID, accumID, expenseID, j.ID, "asset:"+key)
		return err
	})
	if e != nil {
		return nil, e
	}
	// Acquisition journal + asset and unique posting key commit atomically.
	return map[string]string{"id": id, "journal_id": j.ID}, nil
}

type DepreciationPreview struct {
	AssetID     string `json:"asset_id"`
	Month       string `json:"month"`
	Amount      int64  `json:"amount"`
	BookAfter   int64  `json:"book_after"`
	Fingerprint string `json:"fingerprint"`
}

func PreviewDepreciation(c *sql.DB, id, month string) (DepreciationPreview, error) {
	p := DepreciationPreview{AssetID: id, Month: month}
	if e := budgetMonth(month); e != nil {
		return p, e
	}
	var a FixedAsset
	e := c.QueryRow(`SELECT a.id,a.name,a.acquired_date,a.cost,a.salvage,a.life_months,a.method,a.asset_account_id,a.accum_account_id,a.expense_account_id,a.posted_months,a.accumulated
FROM fixed_assets a WHERE a.id=? AND NOT EXISTS (SELECT 1 FROM trash_items t WHERE t.record_type='fixed_asset' AND t.record_id=a.id)`, id).Scan(&a.ID, &a.Name, &a.Acquired, &a.Cost, &a.Salvage, &a.LifeMonths, &a.Method, &a.AssetID, &a.AccumID, &a.ExpenseID, &a.PostedMonths, &a.Accumulated)
	if e != nil {
		return p, e
	}
	acquired, _ := time.Parse("2006-01-02", a.Acquired)
	first, _ := time.Parse("2006-01-02", acquired.Format("2006-01")+"-01")
	expected := first.AddDate(0, a.PostedMonths+1, 0).Format("2006-01")
	if month != expected || a.PostedMonths >= a.LifeMonths {
		return p, errors.New("Penyusutan harus berurutan mulai bulan setelah pembelian; umur manfaat sudah habis atau periode keliru")
	}
	end := monthEndExclusive(month)
	endDate, _ := time.Parse("2006-01-02", end)
	end = endDate.AddDate(0, 0, -1).Format("2006-01-02")
	if e := Closed(c, end); e != nil {
		return p, e
	}
	remaining := a.Cost - a.Salvage - a.Accumulated
	if remaining <= 0 {
		return p, errors.New("Aset sudah disusutkan seluruhnya")
	}
	p.Amount = remaining
	if a.PostedMonths+1 < a.LifeMonths {
		if a.Method == "STRAIGHT_LINE" {
			p.Amount = (a.Cost - a.Salvage) / int64(a.LifeMonths)
		} else {
			n := new(big.Int).Mul(big.NewInt(a.Cost-a.Accumulated), big.NewInt(2))
			p.Amount = n.Div(n, big.NewInt(int64(a.LifeMonths))).Int64()
		}
		if p.Amount < 1 {
			p.Amount = 1
		}
		if p.Amount > remaining {
			p.Amount = remaining
		}
	}
	p.BookAfter = a.Cost - a.Accumulated - p.Amount
	raw, _ := json.Marshal(struct {
		ID, Month           string
		Amount, Cost, Accum int64
		Posted              int
	}{id, month, p.Amount, a.Cost, a.Accumulated, a.PostedMonths})
	hash := sha256.Sum256(raw)
	p.Fingerprint = hex.EncodeToString(hash[:])
	return p, nil
}
func PostDepreciation(c *sql.DB, id, month, fingerprint string) (any, error) {
	p, e := PreviewDepreciation(c, id, month)
	if e != nil {
		return nil, e
	}
	if fingerprint == "" || fingerprint != p.Fingerprint {
		return nil, errors.New("Pratinjau penyusutan berubah; hitung ulang")
	}
	var expense, accum string
	if e = c.QueryRow("SELECT expense_account_id,accum_account_id FROM fixed_assets WHERE id=?", id).Scan(&expense, &accum); e != nil {
		return nil, e
	}
	endDate, _ := time.Parse("2006-01-02", monthEndExclusive(month))
	date := endDate.AddDate(0, 0, -1).Format("2006-01-02")
	j, e := createJournalTagged(c, date, "Penyusutan "+month, []models.CreateEntry{{AccountID: expense, Debit: p.Amount}, {AccountID: accum, Credit: p.Amount}}, "", "", func(tx *sql.Tx, j models.Journal) error {
		_, err := tx.Exec("INSERT INTO depreciation_postings(asset_id,month,amount,journal_id,posting_key) VALUES(?,?,?,?,?)", id, month, p.Amount, j.ID, "depreciation:"+id+":"+month)
		if err != nil {
			return err
		}
		_, err = tx.Exec("UPDATE fixed_assets SET posted_months=posted_months+1,accumulated=accumulated+? WHERE id=?", p.Amount, id)
		return err
	})
	if e != nil {
		return nil, e
	}
	return map[string]any{"journal_id": j.ID, "amount": p.Amount, "book_after": p.BookAfter}, nil
}

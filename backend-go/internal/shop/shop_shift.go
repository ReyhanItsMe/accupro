package shop

import (
	"accupro/backend/internal/services"
	"database/sql"
	"errors"
	"strings"

	"github.com/google/uuid"
)

// Shifts track cash in the drawer. Expected cash = opening float + cash sales - cash refunds + cash in - cash out.
// Cash in and out are recorded on the shift only; they are not posted to the journal yet (see docs/RELEASE_STATUS_KASIR.md).

type ShopCashMovement struct {
	ID        string `json:"id"`
	Kind      string `json:"kind"`
	Amount    int64  `json:"amount"`
	Reason    string `json:"reason"`
	CreatedAt string `json:"created_at"`
}

type ShopShift struct {
	ID           string             `json:"id"`
	CashierLabel string             `json:"cashier_label"`
	OpenedAt     string             `json:"opened_at"`
	OpeningFloat int64              `json:"opening_float"`
	ClosedAt     string             `json:"closed_at"`
	ExpectedCash int64              `json:"expected_cash"`
	CountedCash  int64              `json:"counted_cash"`
	Difference   int64              `json:"difference"`
	Note         string             `json:"note"`
	CashSales    int64              `json:"cash_sales"`
	CashRefunds  int64              `json:"cash_refunds"`
	CashIn       int64              `json:"cash_in"`
	CashOut      int64              `json:"cash_out"`
	Movements    []ShopCashMovement `json:"movements"`
}

// shopShiftTotals reads the cash activity of a shift from its sales, refunds, and cash movements.
func shopShiftTotals(q services.SQLRunner, s *ShopShift) error {
	if err := q.QueryRow(`SELECT COALESCE(SUM(p.amount),0) FROM shop_sale_payments p JOIN shop_sales s ON s.id=p.sale_id
WHERE s.shift_id=? AND s.status='COMPLETED' AND p.method='CASH'`, s.ID).Scan(&s.CashSales); err != nil {
		return err
	}
	if err := q.QueryRow(`SELECT COALESCE(SUM(r.amount),0) FROM shop_returns r JOIN shop_sales s ON s.id=r.sale_id
WHERE s.shift_id=? AND r.refund_method='CASH'`, s.ID).Scan(&s.CashRefunds); err != nil {
		return err
	}
	if err := q.QueryRow(`SELECT COALESCE(SUM(CASE WHEN kind='IN' THEN amount ELSE 0 END),0),COALESCE(SUM(CASE WHEN kind='OUT' THEN amount ELSE 0 END),0)
FROM shop_shift_cash_movements WHERE shift_id=?`, s.ID).Scan(&s.CashIn, &s.CashOut); err != nil {
		return err
	}
	return nil
}

func shopShiftExpected(s ShopShift) int64 {
	return s.OpeningFloat + s.CashSales - s.CashRefunds + s.CashIn - s.CashOut
}

func shopShiftByQuery(q services.SQLRunner, query string, args ...any) (ShopShift, bool, error) {
	var s ShopShift
	var closedAt, note sql.NullString
	var expected, counted, diff sql.NullInt64
	err := q.QueryRow(`SELECT id,cashier_label,opened_at,opening_float,closed_at,expected_cash,counted_cash,difference,note FROM shop_shifts `+query, args...).
		Scan(&s.ID, &s.CashierLabel, &s.OpenedAt, &s.OpeningFloat, &closedAt, &expected, &counted, &diff, &note)
	if errors.Is(err, sql.ErrNoRows) {
		return s, false, nil
	}
	if err != nil {
		return s, false, err
	}
	s.ClosedAt, s.Note = closedAt.String, note.String
	s.ExpectedCash, s.CountedCash, s.Difference = expected.Int64, counted.Int64, diff.Int64
	if err := shopShiftTotals(q, &s); err != nil {
		return s, false, err
	}
	if !closedAt.Valid {
		s.ExpectedCash = shopShiftExpected(s)
	}
	rows, err := q.Query("SELECT id,kind,amount,reason,created_at FROM shop_shift_cash_movements WHERE shift_id=? ORDER BY created_at,id", s.ID)
	if err != nil {
		return s, false, err
	}
	defer rows.Close()
	s.Movements = []ShopCashMovement{}
	for rows.Next() {
		var m ShopCashMovement
		if err := rows.Scan(&m.ID, &m.Kind, &m.Amount, &m.Reason, &m.CreatedAt); err != nil {
			return s, false, err
		}
		s.Movements = append(s.Movements, m)
	}
	return s, true, rows.Err()
}

// ShopOpenShift returns the open shift, if any.
func ShopOpenShift(c *sql.DB) (ShopShift, bool, error) {
	return shopShiftByQuery(c, "WHERE closed_at IS NULL")
}

// ShopShiftHistory lists closed shifts, newest first.
func ShopShiftHistory(c *sql.DB, limit int) ([]ShopShift, error) {
	if limit < 1 || limit > 100 {
		limit = 30
	}
	rows, err := c.Query("SELECT id FROM shop_shifts WHERE closed_at IS NOT NULL ORDER BY closed_at DESC LIMIT ?", limit)
	if err != nil {
		return nil, err
	}
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return nil, err
		}
		ids = append(ids, id)
	}
	rows.Close()
	out := []ShopShift{}
	for _, id := range ids {
		s, ok, err := shopShiftByQuery(c, "WHERE id=?", id)
		if err != nil {
			return nil, err
		}
		if ok {
			out = append(out, s)
		}
	}
	return out, nil
}

func OpenShopShift(c *sql.DB, label string, openingFloat int64, note string) (ShopShift, error) {
	label, note = strings.TrimSpace(label), strings.TrimSpace(note)
	if runeCount(label) > 60 || runeCount(note) > 300 {
		return ShopShift{}, errors.New("Nama kasir maksimal 60 dan catatan maksimal 300 karakter")
	}
	if openingFloat < 0 || openingFloat > services.SafeMax {
		return ShopShift{}, errors.New("Kas awal tidak valid")
	}
	if _, open, err := ShopOpenShift(c); err != nil {
		return ShopShift{}, err
	} else if open {
		return ShopShift{}, errors.New("Masih ada shift yang terbuka; tutup dahulu")
	}
	id := uuid.NewString()
	now := shopNowUTC()
	if _, err := c.Exec("INSERT INTO shop_shifts(id,cashier_label,opened_at,opening_float,note) VALUES(?,?,?,?,?)", id, label, now, openingFloat, note); err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			return ShopShift{}, errors.New("Masih ada shift yang terbuka; tutup dahulu")
		}
		return ShopShift{}, err
	}
	s, _, err := shopShiftByQuery(c, "WHERE id=?", id)
	return s, err
}

// AddShopCashMovement records cash taken in or paid out of the drawer during the open shift.
func AddShopCashMovement(c *sql.DB, kind string, amount int64, reason string) (ShopShift, error) {
	reason = strings.TrimSpace(reason)
	if kind != "IN" && kind != "OUT" {
		return ShopShift{}, errors.New("Jenis kas harus masuk atau keluar")
	}
	if amount < 1 || amount > services.SafeMax {
		return ShopShift{}, errors.New("Jumlah kas harus lebih dari nol")
	}
	if n := runeCount(reason); n < 3 || n > 300 {
		return ShopShift{}, errors.New("Alasan kas wajib diisi (3 sampai 300 karakter)")
	}
	open, ok, err := ShopOpenShift(c)
	if err != nil {
		return ShopShift{}, err
	}
	if !ok {
		return ShopShift{}, errors.New("Buka shift dahulu")
	}
	if _, err := c.Exec("INSERT INTO shop_shift_cash_movements(id,shift_id,kind,amount,reason,created_at) VALUES(?,?,?,?,?,?)",
		uuid.NewString(), open.ID, kind, amount, reason, shopNowUTC()); err != nil {
		return ShopShift{}, err
	}
	s, _, err := shopShiftByQuery(c, "WHERE id=?", open.ID)
	return s, err
}

// CloseShopShift counts the drawer and stores the difference against expected cash.
func CloseShopShift(c *sql.DB, counted int64, note string) (ShopShift, error) {
	note = strings.TrimSpace(note)
	if counted < 0 || counted > services.SafeMax || runeCount(note) > 300 {
		return ShopShift{}, errors.New("Hitungan kas tidak valid")
	}
	open, ok, err := ShopOpenShift(c)
	if err != nil {
		return ShopShift{}, err
	}
	if !ok {
		return ShopShift{}, errors.New("Tidak ada shift yang terbuka")
	}
	if open.ExpectedCash < 0 {
		return ShopShift{}, errors.New("Kas yang diharapkan negatif karena pengembalian tunai melebihi tunai diterima; periksa retur")
	}
	diff := counted - open.ExpectedCash
	res, err := c.Exec("UPDATE shop_shifts SET closed_at=?,expected_cash=?,counted_cash=?,difference=?,note=? WHERE id=? AND closed_at IS NULL",
		shopNowUTC(), open.ExpectedCash, counted, diff, note, open.ID)
	if err != nil {
		return ShopShift{}, err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return ShopShift{}, errors.New("Shift sudah ditutup")
	}
	s, _, err := shopShiftByQuery(c, "WHERE id=?", open.ID)
	return s, err
}

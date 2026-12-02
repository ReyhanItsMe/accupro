package services

import (
	"accupro/backend/internal/db"
	"accupro/backend/internal/models"
	"bytes"
	"fmt"
	"testing"
)

func TestDepreciationMethodsAndPeriodIdempotency(t *testing.T) {
	s, e := db.New(t.TempDir(), bytes.Repeat([]byte{24}, 32))
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	get := func(code string) string {
		var x string
		if err := s.DB.QueryRow("SELECT id FROM accounts WHERE code=?", code).Scan(&x); err != nil {
			t.Fatal(err)
		}
		return x
	}
	asset, e := CreateAccount(s.DB, models.Account{Code: "1501", Name: "Peralatan", Category: "ASSET", NormalBalance: "DEBIT"})
	if e != nil {
		t.Fatal(e)
	}
	accum, e := CreateAccount(s.DB, models.Account{Code: "1599", Name: "Akumulasi penyusutan", Category: "ASSET", NormalBalance: "CREDIT"})
	if e != nil {
		t.Fatal(e)
	}
	cash, expense := get("1101"), get("5101")
	for _, method := range []string{"STRAIGHT_LINE", "DECLINING_200"} {
		result, e := CreateFixedAsset(s.DB, method, "2026-01-01", method, asset.ID, accum.ID, expense, cash, method+"-asset-unique", 1200, 120, 12)
		if e != nil {
			t.Fatal(e)
		}
		id := result.(map[string]string)["id"]
		if _, e = CreateFixedAsset(s.DB, method, "2026-01-01", method, asset.ID, accum.ID, expense, cash, method+"-asset-unique", 1200, 120, 12); e == nil {
			t.Fatal("duplicate acquisition")
		}
		if _, e = PreviewDepreciation(s.DB, id, "2026-03"); e == nil {
			t.Fatal("skipped month")
		}
		p, e := PreviewDepreciation(s.DB, id, "2026-02")
		if e != nil {
			t.Fatal(e)
		}
		expected := int64(90)
		if method == "DECLINING_200" {
			expected = 200
		}
		if p.Amount != expected {
			t.Fatalf("%s depreciation %+v", method, p)
		}
		if _, e = PostDepreciation(s.DB, id, "2026-02", "invalid"); e == nil {
			t.Fatal("wrong preview")
		}
		if _, e = PostDepreciation(s.DB, id, "2026-02", p.Fingerprint); e != nil {
			t.Fatal(e)
		}
		if _, e = PostDepreciation(s.DB, id, "2026-02", p.Fingerprint); e == nil {
			t.Fatal("duplicate depreciation")
		}
		for month := 3; month <= 13; month++ {
			year := 2026
			m := month
			if month > 12 {
				year = 2027
				m = month - 12
			}
			mm := fmtMonth(year, m)
			p, e = PreviewDepreciation(s.DB, id, mm)
			if e != nil {
				t.Fatal(e)
			}
			if _, e = PostDepreciation(s.DB, id, mm, p.Fingerprint); e != nil {
				t.Fatal(e)
			}
		}
		assets, e := FixedAssets(s.DB)
		if e != nil {
			t.Fatal(e)
		}
		for _, a := range assets {
			if a.ID == id && (a.PostedMonths != 12 || a.Cost-a.Accumulated != 120) {
				t.Fatalf("salvage %+v", a)
			}
		}
	}
	report, e := Report(s.DB, "BALANCE_SHEET", "", "2027-01-31")
	if e != nil || report.Assets != -2160 {
		t.Fatalf("contra-asset accounting %+v %v", report, e)
	}
}
func fmtMonth(y, m int) string { return fmt.Sprintf("%04d-%02d", y, m) }

package db

import (
	"database/sql"
	"fmt"
	"github.com/google/uuid"
)

const schema = `
CREATE TABLE IF NOT EXISTS license_state(id INTEGER PRIMARY KEY CHECK(id=1),license_token TEXT NOT NULL,license_id TEXT NOT NULL,device_id TEXT NOT NULL,issued_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,last_seen_at INTEGER NOT NULL,activated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS security_state(id INTEGER PRIMARY KEY CHECK(id=1),pin_hash TEXT NOT NULL,recovery_hash TEXT NOT NULL,failed_attempts INTEGER NOT NULL DEFAULT 0,lock_until INTEGER NOT NULL DEFAULT 0,biometric_enabled INTEGER NOT NULL DEFAULT 0 CHECK(biometric_enabled IN (0,1)));
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,code TEXT NOT NULL UNIQUE,name TEXT NOT NULL,category TEXT NOT NULL CHECK(category IN ('ASSET','LIABILITY','EQUITY','REVENUE','EXPENSE')),normal_balance TEXT NOT NULL CHECK(normal_balance IN ('DEBIT','CREDIT')),is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)));
CREATE TABLE IF NOT EXISTS journals(id TEXT PRIMARY KEY,reference_no TEXT NOT NULL UNIQUE,transaction_date TEXT NOT NULL,description TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS journal_entries(id TEXT PRIMARY KEY,journal_id TEXT NOT NULL REFERENCES journals(id) ON DELETE CASCADE,account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,debit INTEGER NOT NULL DEFAULT 0 CHECK(debit>=0),credit INTEGER NOT NULL DEFAULT 0 CHECK(credit>=0),memo TEXT,CHECK((debit>0 AND credit=0) OR (credit>0 AND debit=0)));
CREATE TABLE IF NOT EXISTS app_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS migration_state(id INTEGER PRIMARY KEY CHECK(id=1),complete INTEGER NOT NULL CHECK(complete=1));
CREATE INDEX IF NOT EXISTS idx_journals_date ON journals(transaction_date DESC,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_entries_journal ON journal_entries(journal_id);
CREATE INDEX IF NOT EXISTS idx_entries_account ON journal_entries(account_id);
`

var defaults = [][4]string{{"1101", "Kas Tunai", "ASSET", "DEBIT"}, {"1102", "Rekening Bank", "ASSET", "DEBIT"}, {"1201", "Piutang Usaha", "ASSET", "DEBIT"}, {"2101", "Hutang Usaha", "LIABILITY", "CREDIT"}, {"3101", "Modal Pemilik", "EQUITY", "CREDIT"}, {"4101", "Pendapatan Usaha", "REVENUE", "CREDIT"}, {"5101", "Beban Operasional", "EXPENSE", "DEBIT"}, {"5102", "Beban Perlengkapan", "EXPENSE", "DEBIT"}}

func (s *Store) Migrate() error {
	if _, err := s.DB.Exec("PRAGMA foreign_keys=ON"); err != nil {
		return err
	}
	var version int
	if err := s.DB.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	if version > 16 {
		return fmt.Errorf("future schema %d", version)
	}
	if version > 0 && version < 4 {
		return fmt.Errorf("legacy schema %d requires explicit portable backup import; original untouched", version)
	}
	if _, err := s.DB.Exec(schema); err != nil {
		return err
	}
	// v5 is additive: never rewrite journal rows or change their existing identifiers.
	if version < 5 {
		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if _, err = tx.Exec(`
CREATE TABLE IF NOT EXISTS account_groups(id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS account_group_links(account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,group_id TEXT NOT NULL REFERENCES account_groups(id) ON DELETE RESTRICT);
CREATE TABLE IF NOT EXISTS journal_tags(journal_id TEXT PRIMARY KEY REFERENCES journals(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('ADJUSTMENT','CLOSING')),posting_key TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS period_closures(period TEXT PRIMARY KEY, journal_id TEXT NOT NULL UNIQUE REFERENCES journals(id),posting_key TEXT NOT NULL UNIQUE);
CREATE INDEX IF NOT EXISTS idx_tags_kind ON journal_tags(kind);
PRAGMA user_version=5;`); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	if version < 6 {
		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if _, err = tx.Exec(`CREATE TABLE IF NOT EXISTS budgets(account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,month TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>=0 AND amount<=9007199254740991),PRIMARY KEY(account_id,month)); PRAGMA user_version=6;`); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	if version < 7 {
		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if _, err = tx.Exec(`CREATE TABLE IF NOT EXISTS open_items(id TEXT PRIMARY KEY,kind TEXT NOT NULL CHECK(kind IN ('AR','AP')),party TEXT NOT NULL,due_date TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),settled INTEGER NOT NULL DEFAULT 0 CHECK(settled>=0 AND settled<=amount),account_id TEXT NOT NULL REFERENCES accounts(id),origin_journal_id TEXT NOT NULL UNIQUE REFERENCES journals(id),posting_key TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS open_item_payments(id TEXT PRIMARY KEY,item_id TEXT NOT NULL REFERENCES open_items(id),journal_id TEXT NOT NULL UNIQUE REFERENCES journals(id),amount INTEGER NOT NULL CHECK(amount>0),paid_date TEXT NOT NULL,posting_key TEXT NOT NULL UNIQUE);
CREATE INDEX IF NOT EXISTS idx_open_items_due ON open_items(kind,due_date);
CREATE INDEX IF NOT EXISTS idx_item_payments_date ON open_item_payments(item_id,paid_date);
PRAGMA user_version=7;`); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	if version < 8 {
		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if _, err = tx.Exec(`CREATE TABLE IF NOT EXISTS bank_clearings(entry_id TEXT PRIMARY KEY REFERENCES journal_entries(id),cleared_date TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bank_reconciliations(as_of TEXT PRIMARY KEY,statement_balance INTEGER NOT NULL,book_balance INTEGER NOT NULL,cleared_balance INTEGER NOT NULL,posting_key TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS petty_cash_events(id TEXT PRIMARY KEY,journal_id TEXT NOT NULL UNIQUE REFERENCES journals(id),kind TEXT NOT NULL CHECK(kind IN ('FUND','REFILL','EXPENSE')),posting_key TEXT NOT NULL UNIQUE);
PRAGMA user_version=8;`); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	if version < 9 {
		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if _, err = tx.Exec(`CREATE TABLE IF NOT EXISTS employees(id TEXT PRIMARY KEY,name TEXT NOT NULL,is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)));
CREATE TABLE IF NOT EXISTS payroll_runs(id TEXT PRIMARY KEY,employee_id TEXT NOT NULL REFERENCES employees(id),month TEXT NOT NULL,paid_date TEXT NOT NULL,base_salary INTEGER NOT NULL CHECK(base_salary>=0),allowance INTEGER NOT NULL CHECK(allowance>=0),other_deduction INTEGER NOT NULL CHECK(other_deduction>=0),pph21_manual INTEGER NOT NULL CHECK(pph21_manual>=0),net_pay INTEGER NOT NULL CHECK(net_pay>0),journal_id TEXT NOT NULL UNIQUE REFERENCES journals(id),posting_key TEXT NOT NULL UNIQUE,UNIQUE(employee_id,month));
PRAGMA user_version=9;`); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	if version < 10 {
		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if _, err = tx.Exec(`CREATE TABLE IF NOT EXISTS inventory_items(id TEXT PRIMARY KEY,sku TEXT NOT NULL UNIQUE,name TEXT NOT NULL,method TEXT NOT NULL CHECK(method IN ('FIFO','AVERAGE')),inventory_account_id TEXT NOT NULL REFERENCES accounts(id),cogs_account_id TEXT NOT NULL REFERENCES accounts(id),revenue_account_id TEXT NOT NULL REFERENCES accounts(id),quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity>=0),total_cost INTEGER NOT NULL DEFAULT 0 CHECK(total_cost>=0));
CREATE TABLE IF NOT EXISTS inventory_layers(id TEXT PRIMARY KEY,item_id TEXT NOT NULL REFERENCES inventory_items(id),remaining_qty INTEGER NOT NULL CHECK(remaining_qty>=0),unit_cost INTEGER NOT NULL CHECK(unit_cost>0),purchased_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_inventory_layers ON inventory_layers(item_id,purchased_at,id);
CREATE TABLE IF NOT EXISTS inventory_movements(id TEXT PRIMARY KEY,item_id TEXT NOT NULL REFERENCES inventory_items(id),kind TEXT NOT NULL CHECK(kind IN ('PURCHASE','SALE')),quantity INTEGER NOT NULL CHECK(quantity>0),total_cost INTEGER NOT NULL CHECK(total_cost>0),sales_amount INTEGER NOT NULL DEFAULT 0 CHECK(sales_amount>=0),journal_id TEXT NOT NULL UNIQUE REFERENCES journals(id),posting_key TEXT NOT NULL UNIQUE,transaction_date TEXT NOT NULL);
PRAGMA user_version=10;`); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	if version < 11 {
		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if _, err = tx.Exec(`CREATE TABLE IF NOT EXISTS fixed_assets(id TEXT PRIMARY KEY,name TEXT NOT NULL,acquired_date TEXT NOT NULL,cost INTEGER NOT NULL CHECK(cost>0),salvage INTEGER NOT NULL CHECK(salvage>=0 AND salvage<cost),life_months INTEGER NOT NULL CHECK(life_months BETWEEN 1 AND 600),method TEXT NOT NULL CHECK(method IN ('STRAIGHT_LINE','DECLINING_200')),asset_account_id TEXT NOT NULL REFERENCES accounts(id),accum_account_id TEXT NOT NULL REFERENCES accounts(id),expense_account_id TEXT NOT NULL REFERENCES accounts(id),acquisition_journal_id TEXT NOT NULL UNIQUE REFERENCES journals(id),posting_key TEXT NOT NULL UNIQUE,posted_months INTEGER NOT NULL DEFAULT 0,accumulated INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS depreciation_postings(asset_id TEXT NOT NULL REFERENCES fixed_assets(id),month TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),journal_id TEXT NOT NULL UNIQUE REFERENCES journals(id),posting_key TEXT NOT NULL UNIQUE,PRIMARY KEY(asset_id,month));
PRAGMA user_version=11;`); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	if version < 12 {
		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if _, err = tx.Exec(`CREATE TABLE IF NOT EXISTS tax_rules(id TEXT PRIMARY KEY,rate_bps INTEGER NOT NULL,exempt_amount INTEGER NOT NULL,turnover_limit INTEGER NOT NULL,facility_years INTEGER NOT NULL,berlaku_mulai TEXT NOT NULL,sumber TEXT NOT NULL);
INSERT OR IGNORE INTO tax_rules VALUES('umkm-pre2026',50,500000000,4800000000,7,'2022-12-20','PP 55/2022 Pasal 56-60');
INSERT OR IGNORE INTO tax_rules VALUES('umkm-2026',50,500000000,4800000000,0,'2026-04-22','PP 20/2026 Pasal I angka 3-6 dan Pasal II');
CREATE TABLE IF NOT EXISTS tax_business_profile(id INTEGER PRIMARY KEY CHECK(id=1),taxpayer_type TEXT NOT NULL DEFAULT 'orang pribadi',prior_year_turnover INTEGER,eligible INTEGER NOT NULL DEFAULT 0,first_registered_year INTEGER,tax_year INTEGER);
INSERT OR IGNORE INTO tax_business_profile(id,taxpayer_type) VALUES(1,'orang pribadi');
CREATE TABLE IF NOT EXISTS umkm_turnover(id TEXT PRIMARY KEY,month TEXT NOT NULL UNIQUE,turnover INTEGER NOT NULL CHECK(turnover>=0),taxable INTEGER NOT NULL CHECK(taxable>=0),tax INTEGER NOT NULL CHECK(tax>=0),journal_id TEXT REFERENCES journals(id),posting_key TEXT NOT NULL UNIQUE,rule_id TEXT NOT NULL REFERENCES tax_rules(id));
CREATE TABLE IF NOT EXISTS employee_tax_profiles(employee_id TEXT PRIMARY KEY REFERENCES employees(id),ptkp TEXT NOT NULL,full_year INTEGER NOT NULL CHECK(full_year=1));
CREATE TABLE IF NOT EXISTS payroll_tax_details(payroll_id TEXT PRIMARY KEY REFERENCES payroll_runs(id),pension INTEGER NOT NULL CHECK(pension>=0),category TEXT NOT NULL,rate_bps INTEGER NOT NULL,annual_tax INTEGER,source TEXT NOT NULL);
PRAGMA user_version=12;`); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	if version < 13 {
		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if _, err = tx.Exec(`CREATE TABLE IF NOT EXISTS employee_tax_year_profiles(employee_id TEXT NOT NULL REFERENCES employees(id),tax_year INTEGER NOT NULL CHECK(tax_year BETWEEN 1900 AND 2199),ptkp TEXT NOT NULL,start_month INTEGER NOT NULL CHECK(start_month BETWEEN 1 AND 12),end_month INTEGER NOT NULL CHECK(end_month BETWEEN start_month AND 12),PRIMARY KEY(employee_id,tax_year));
INSERT OR IGNORE INTO employee_tax_year_profiles(employee_id,tax_year,ptkp,start_month,end_month)
SELECT DISTINCT profile.employee_id,CAST(substr(run.month,1,4) AS INTEGER),profile.ptkp,1,12
FROM employee_tax_profiles profile JOIN payroll_runs run ON run.employee_id=profile.employee_id JOIN payroll_tax_details detail ON detail.payroll_id=run.id;
CREATE TABLE IF NOT EXISTS payroll_tax_adjustments(payroll_id TEXT PRIMARY KEY REFERENCES payroll_runs(id),withholding INTEGER NOT NULL CHECK(withholding BETWEEN -9007199254740991 AND 9007199254740991),refund_account_id TEXT REFERENCES accounts(id));
PRAGMA user_version=13;`); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	if version < 14 {
		columns, err := s.DB.Query("PRAGMA table_info(employee_tax_year_profiles)")
		if err != nil {
			return err
		}
		hasTaxSubjectColumn := false
		for columns.Next() {
			var cid, notNull, primaryKey int
			var name, columnType string
			var defaultValue sql.NullString
			if err = columns.Scan(&cid, &name, &columnType, &notNull, &defaultValue, &primaryKey); err != nil {
				columns.Close()
				return err
			}
			if name == "tax_subject_full_year" {
				hasTaxSubjectColumn = true
			}
		}
		err = columns.Err()
		columns.Close()
		if err != nil {
			return err
		}
		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if !hasTaxSubjectColumn {
			if _, err = tx.Exec("ALTER TABLE employee_tax_year_profiles ADD COLUMN tax_subject_full_year INTEGER NOT NULL DEFAULT 1 CHECK(tax_subject_full_year IN (0,1))"); err != nil {
				return err
			}
		}
		if _, err = tx.Exec("PRAGMA user_version=14"); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	if version < 15 {
		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if _, err = tx.Exec(`CREATE TABLE IF NOT EXISTS trash_settings(id INTEGER PRIMARY KEY CHECK(id=1),retention_days INTEGER NOT NULL CHECK(retention_days IN (3,7,15,30)));
INSERT OR IGNORE INTO trash_settings(id,retention_days) VALUES(1,30);
CREATE TABLE IF NOT EXISTS trash_items(id TEXT PRIMARY KEY,record_type TEXT NOT NULL,record_id TEXT NOT NULL,label TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',trashed_at INTEGER NOT NULL,purge_at INTEGER NOT NULL,UNIQUE(record_type,record_id));
CREATE TABLE IF NOT EXISTS trash_journal_links(item_id TEXT NOT NULL REFERENCES trash_items(id) ON DELETE CASCADE,journal_id TEXT NOT NULL UNIQUE REFERENCES journals(id),PRIMARY KEY(item_id,journal_id));
CREATE INDEX IF NOT EXISTS idx_trash_expiry ON trash_items(purge_at);
CREATE INDEX IF NOT EXISTS idx_trash_journal_links_item ON trash_journal_links(item_id);
PRAGMA user_version=15;`); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	// v16 is additive: cashier tables and settings only. Existing rows, accounts and journals are untouched.
	if version < 16 {
		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		defer tx.Rollback()
		if err = migrateShopV16(tx); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	var count int
	if err := s.DB.QueryRow("SELECT count(*) FROM accounts").Scan(&count); err != nil {
		return err
	}
	if count == 0 {
		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		for _, r := range defaults {
			if _, err = tx.Exec("INSERT INTO accounts(id,code,name,category,normal_balance) VALUES(?,?,?,?,?)", uuid.NewString(), r[0], r[1], r[2], r[3]); err != nil {
				tx.Rollback()
				return err
			}
		}
		if err = tx.Commit(); err != nil {
			return err
		}
	}
	var integrity string
	if err := s.DB.QueryRow("PRAGMA integrity_check").Scan(&integrity); err != nil {
		return err
	}
	if integrity != "ok" {
		return fmt.Errorf("corrupt database: %s", integrity)
	}
	return nil
}

package db

import (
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
PRAGMA user_version=4;`

var defaults = [][4]string{{"1101", "Kas Tunai", "ASSET", "DEBIT"}, {"1102", "Rekening Bank", "ASSET", "DEBIT"}, {"1201", "Piutang Usaha", "ASSET", "DEBIT"}, {"2101", "Hutang Usaha", "LIABILITY", "CREDIT"}, {"3101", "Modal Pemilik", "EQUITY", "CREDIT"}, {"4101", "Pendapatan Usaha", "REVENUE", "CREDIT"}, {"5101", "Beban Operasional", "EXPENSE", "DEBIT"}, {"5102", "Beban Perlengkapan", "EXPENSE", "DEBIT"}}

func (s *Store) Migrate() error {
	if _, err := s.DB.Exec("PRAGMA foreign_keys=ON"); err != nil {
		return err
	}
	var version int
	if err := s.DB.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	if version > 4 {
		return fmt.Errorf("future schema %d", version)
	}
	if version > 0 && version < 4 {
		return fmt.Errorf("legacy schema %d requires explicit portable backup import; original untouched", version)
	}
	if _, err := s.DB.Exec(schema); err != nil {
		return err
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

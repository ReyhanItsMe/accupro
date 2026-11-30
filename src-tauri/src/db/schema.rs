use crate::error::AppError;
use rusqlite::{Connection, OptionalExtension, params};
use std::collections::HashMap;
use uuid::Uuid;

const DEFAULT_ACCOUNTS: [(&str, &str, &str, &str); 8] = [
    ("1101", "Kas Tunai", "ASSET", "DEBIT"),
    ("1102", "Rekening Bank", "ASSET", "DEBIT"),
    ("1201", "Piutang Usaha", "ASSET", "DEBIT"),
    ("2101", "Hutang Usaha", "LIABILITY", "CREDIT"),
    ("3101", "Modal Pemilik", "EQUITY", "CREDIT"),
    ("4101", "Pendapatan Usaha", "REVENUE", "CREDIT"),
    ("5101", "Beban Operasional", "EXPENSE", "DEBIT"),
    ("5102", "Beban Perlengkapan", "EXPENSE", "DEBIT"),
];
fn table_exists(conn: &Connection, name: &str) -> Result<bool, AppError> {
    Ok(conn
        .query_row(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?1",
            [name],
            |_| Ok(()),
        )
        .optional()?
        .is_some())
}
fn old_schema(conn: &Connection) -> Result<bool, AppError> {
    if !table_exists(conn, "accounts")? {
        return Ok(false);
    }
    let mut stmt = conn.prepare("PRAGMA table_info(accounts)")?;
    let cols = stmt
        .query_map([], |row| row.get::<_, String>(1))?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(!cols.iter().any(|col| col == "id"))
}
fn legacy_code(code: &str) -> &str {
    match code {
        "1-1000" => "1101",
        "1-1100" => "1102",
        "1-1200" => "1201",
        "1-1300" => "1301",
        "2-1000" => "2101",
        "3-1000" => "3101",
        "4-1000" => "4101",
        "5-1000" => "5101",
        "5-2000" => "5103",
        "5-3000" => "5104",
        _ => code,
    }
}
fn legacy_category(kind: &str) -> &'static str {
    match kind {
        "Aset" => "ASSET",
        "Kewajiban" => "LIABILITY",
        "Ekuitas" => "EQUITY",
        "Pendapatan" => "REVENUE",
        _ => "EXPENSE",
    }
}
fn migrate_legacy(tx: &rusqlite::Transaction<'_>) -> Result<(), AppError> {
    let mut ids = HashMap::new();
    {
        let mut stmt = tx.prepare(
            "SELECT code,name,account_type,normal_balance FROM legacy_accounts ORDER BY code",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
            ))
        })?;
        for row in rows {
            let (code, name, kind, normal) = row?;
            let id = Uuid::new_v4().to_string();
            tx.execute(
                "INSERT INTO accounts(id,code,name,category,normal_balance) VALUES(?1,?2,?3,?4,?5)",
                params![
                    id,
                    legacy_code(&code),
                    name,
                    legacy_category(&kind),
                    if normal == "debit" { "DEBIT" } else { "CREDIT" }
                ],
            )?;
            ids.insert(code, id);
        }
    }
    {
        let mut stmt = tx.prepare("SELECT id,date,description FROM legacy_journals ORDER BY id")?;
        let rows = stmt.query_map([], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
            ))
        })?;
        for row in rows {
            let (old_id, date, description) = row?;
            let id = Uuid::new_v4().to_string();
            tx.execute("INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES(?1,?2,?3,?4,?5)",params![id,format!("JRN-DB-{old_id:06}"),date,description,chrono::Utc::now().to_rfc3339()])?;
            let mut lines=tx.prepare("SELECT account_code,debit,credit FROM legacy_journal_lines WHERE journal_id=?1 ORDER BY id")?;
            let entries = lines.query_map([old_id], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, i64>(1)?,
                    r.get::<_, i64>(2)?,
                ))
            })?;
            for entry in entries {
                let (code, debit, credit) = entry?;
                let account = ids.get(&code).ok_or_else(|| {
                    AppError::Validation(format!("Migrasi gagal: akun {code} hilang"))
                })?;
                tx.execute("INSERT INTO journal_entries(id,journal_id,account_id,debit,credit) VALUES(?1,?2,?3,?4,?5)",params![Uuid::new_v4().to_string(),id,account,debit,credit])?;
            }
        }
    }
    tx.execute_batch(
        "DROP TABLE legacy_journal_lines; DROP TABLE legacy_journals; DROP TABLE legacy_accounts;",
    )?;
    Ok(())
}
/// Transactional, idempotent v4 schema. Old v0.15 journal rows survive migration.
pub fn run_migrations(conn: &Connection) -> Result<(), AppError> {
    let version: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    if version > 4 {
        return Err(AppError::Validation(
            "Database berasal dari versi lebih baru; migrasi dihentikan.".into(),
        ));
    }
    let legacy = old_schema(conn)?;
    if legacy {
        conn.execute_batch("PRAGMA foreign_keys=OFF")?;
    }
    let result = (|| -> Result<(), AppError> {
        let tx = conn.unchecked_transaction()?;
        if legacy {
            tx.execute_batch("ALTER TABLE accounts RENAME TO legacy_accounts; ALTER TABLE journals RENAME TO legacy_journals; ALTER TABLE journal_lines RENAME TO legacy_journal_lines;")?;
        }
        tx.execute_batch("\
   CREATE TABLE IF NOT EXISTS license_state(id INTEGER PRIMARY KEY CHECK(id=1),license_token TEXT NOT NULL,license_id TEXT NOT NULL,device_id TEXT NOT NULL,issued_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,last_seen_at INTEGER NOT NULL,activated_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS security_state(id INTEGER PRIMARY KEY CHECK(id=1),pin_hash TEXT NOT NULL,recovery_hash TEXT NOT NULL,failed_attempts INTEGER NOT NULL DEFAULT 0,lock_until INTEGER NOT NULL DEFAULT 0,biometric_enabled INTEGER NOT NULL DEFAULT 0 CHECK(biometric_enabled IN (0,1)));
   CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,code TEXT NOT NULL UNIQUE,name TEXT NOT NULL,category TEXT NOT NULL CHECK(category IN ('ASSET','LIABILITY','EQUITY','REVENUE','EXPENSE')),normal_balance TEXT NOT NULL CHECK(normal_balance IN ('DEBIT','CREDIT')),is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)));
   CREATE TABLE IF NOT EXISTS journals(id TEXT PRIMARY KEY,reference_no TEXT NOT NULL UNIQUE,transaction_date TEXT NOT NULL,description TEXT NOT NULL,created_at TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS journal_entries(id TEXT PRIMARY KEY,journal_id TEXT NOT NULL REFERENCES journals(id) ON DELETE CASCADE,account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,debit INTEGER NOT NULL DEFAULT 0 CHECK(debit>=0),credit INTEGER NOT NULL DEFAULT 0 CHECK(credit>=0),memo TEXT,CHECK((debit>0 AND credit=0) OR (credit>0 AND debit=0)));
   CREATE TABLE IF NOT EXISTS app_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
  ")?;
        if legacy {
            migrate_legacy(&tx)?;
        }
        // Remove old online-auth cache while preserving every financial table/row.
        tx.execute_batch("DROP TABLE IF EXISTS local_session;")?;
        let count: i64 = tx.query_row("SELECT COUNT(*) FROM accounts", [], |r| r.get(0))?;
        if count == 0 {
            for (code, name, category, normal) in DEFAULT_ACCOUNTS {
                tx.execute("INSERT INTO accounts(id,code,name,category,normal_balance) VALUES(?1,?2,?3,?4,?5)",params![Uuid::new_v4().to_string(),code,name,category,normal])?;
            }
        }
        tx.execute_batch("CREATE INDEX IF NOT EXISTS idx_journals_date ON journals(transaction_date DESC,created_at DESC); CREATE INDEX IF NOT EXISTS idx_entries_journal ON journal_entries(journal_id); CREATE INDEX IF NOT EXISTS idx_entries_account ON journal_entries(account_id); PRAGMA user_version=4;")?;
        tx.commit()?;
        Ok(())
    })();
    if legacy {
        conn.execute_batch("PRAGMA foreign_keys=ON")?;
    }
    result?;
    let broken: Option<String> = conn
        .query_row("PRAGMA foreign_key_check", [], |r| r.get(0))
        .optional()?;
    if broken.is_some() {
        return Err(AppError::Validation(
            "Migrasi menghasilkan relasi tidak valid.".into(),
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{db, models::JournalFilter, services::accounting_service};
    #[test]
    fn migrates_v2_snapshot_and_removes_old_login_without_losing_financial_rows() {
        let dir = std::env::temp_dir().join(format!("accupro-v2-migrate-{}", Uuid::new_v4()));
        let path = dir.join("old.db");
        {
            let c = db::open_database(&path).unwrap();
            c.execute("INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES('j1','ref1','2026-11-30','lama','2026-11-30')",[]).unwrap();
            c.execute_batch("DROP TABLE license_state; CREATE TABLE local_session(id INTEGER); PRAGMA user_version=2;").unwrap();
        }
        let c = db::open_database(&path).unwrap();
        assert!(path.with_extension("v2-pre-migration.db").exists());
        assert_eq!(
            accounting_service::get_journals(&c, JournalFilter::default())
                .unwrap()
                .len(),
            1
        );
        assert_eq!(
            c.query_row(
                "SELECT count(*) FROM sqlite_master WHERE name='local_session'",
                [],
                |r| r.get::<_, i64>(0)
            )
            .unwrap(),
            0
        );
        drop(c);
        std::fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn migrates_v1_without_dropping_journals_and_keeps_snapshot() {
        let dir = std::env::temp_dir().join(format!("accupro-migrate-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("old.db");
        {
            let c = Connection::open(&path).unwrap();
            c.execute_batch("PRAGMA foreign_keys=ON; CREATE TABLE accounts(code TEXT PRIMARY KEY,name TEXT NOT NULL,account_type TEXT NOT NULL,normal_balance TEXT NOT NULL); CREATE TABLE journals(id INTEGER PRIMARY KEY AUTOINCREMENT,date TEXT NOT NULL,description TEXT NOT NULL); CREATE TABLE journal_lines(id INTEGER PRIMARY KEY AUTOINCREMENT,journal_id INTEGER NOT NULL REFERENCES journals(id),account_code TEXT NOT NULL REFERENCES accounts(code),account_name TEXT NOT NULL,debit INTEGER NOT NULL,credit INTEGER NOT NULL); INSERT INTO accounts VALUES('1-1000','Kas','Aset','debit'),('4-1000','Jasa','Pendapatan','kredit'); INSERT INTO journals(date,description) VALUES('2026-11-30','Lama'); INSERT INTO journal_lines(journal_id,account_code,account_name,debit,credit) VALUES(1,'1-1000','Kas',100,0),(1,'4-1000','Jasa',0,100); PRAGMA user_version=1;").unwrap();
        }
        let c = db::open_database(&path).unwrap();
        assert!(path.with_extension("v1-pre-migration.db").exists());
        assert_eq!(
            accounting_service::get_journals(&c, JournalFilter::default())
                .unwrap()
                .len(),
            1
        );
        assert!(
            accounting_service::get_accounts(&c)
                .unwrap()
                .iter()
                .any(|a| a.code == "1101")
        );
        run_migrations(&c).unwrap();
        assert_eq!(
            accounting_service::get_journals(&c, JournalFilter::default())
                .unwrap()
                .len(),
            1
        );
        drop(c);
        std::fs::remove_dir_all(dir).unwrap();
    }
}

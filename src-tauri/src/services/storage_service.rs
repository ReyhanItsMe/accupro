use crate::{error::AppError, models::StorageInfo, repositories::settings_repo};
use rusqlite::{Connection, OpenFlags, OptionalExtension, backup::Backup};
use std::{fs, path::Path, time::Duration};
use uuid::Uuid;

pub fn get_all_settings(
    c: &Connection,
) -> Result<std::collections::BTreeMap<String, String>, AppError> {
    settings_repo::all(c)
}
pub fn set_setting(c: &Connection, key: &str, value: &str) -> Result<(), AppError> {
    if key.is_empty()
        || key.len() > 128
        || !key
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || "._-".contains(ch))
        || value.len() > 65_536
    {
        return Err(AppError::Validation(
            "Kunci/nilai setelan tidak valid atau terlalu besar.".into(),
        ));
    }
    settings_repo::set(c, key, value)
}
fn db_path(c: &Connection) -> Result<String, AppError> {
    Ok(c.query_row("PRAGMA database_list", [], |r| r.get::<_, String>(2))?)
}
fn files(storage: &Path) -> Result<Vec<String>, AppError> {
    if !storage.exists() {
        return Ok(vec![]);
    }
    let mut names = Vec::new();
    for e in fs::read_dir(storage)? {
        let e = e?;
        if e.file_type()?.is_file() {
            let s = e.file_name().to_string_lossy().to_string();
            if s.starts_with("accupro-backup-") && s.ends_with(".db") {
                names.push(s);
            }
        }
    }
    names.sort();
    Ok(names)
}
pub fn get_storage_info(c: &Connection, storage: &Path) -> Result<StorageInfo, AppError> {
    let db = db_path(c)?;
    Ok(StorageInfo {
        db_size_bytes: if db.is_empty() {
            0
        } else {
            fs::metadata(db)?.len()
        },
        backup_directory: storage.to_string_lossy().to_string(),
        backups: files(storage)?,
    })
}
pub fn backup_database(c: &Connection, storage: &Path) -> Result<String, AppError> {
    fs::create_dir_all(storage)?;
    let filename = format!(
        "accupro-backup-{}-{}.db",
        chrono::Utc::now().format("%Y%m%dT%H%M%SZ"),
        Uuid::new_v4()
    );
    let target = storage.join(&filename);
    let result = (|| -> Result<(), AppError> {
        let mut dest = Connection::open(&target)?;
        Backup::new(c, &mut dest)?.run_to_completion(100, Duration::from_millis(25), None)?;
        Ok(())
    })();
    if let Err(e) = result {
        let _ = fs::remove_file(target);
        return Err(e);
    }
    Ok(filename)
}
pub fn restore_database(
    c: &mut Connection,
    storage: &Path,
    filename: &str,
) -> Result<(), AppError> {
    if !filename.starts_with("accupro-backup-")
        || !filename.ends_with(".db")
        || filename.len() > 120
        || !filename
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
    {
        return Err(AppError::Validation("Nama file backup tidak valid.".into()));
    }
    let path = storage.join(filename);
    let metadata = fs::symlink_metadata(&path)
        .map_err(|_| AppError::NotFound("Backup tidak ditemukan.".into()))?;
    if !metadata.file_type().is_file() {
        return Err(AppError::Validation(
            "Backup harus file biasa, bukan symlink/direktori.".into(),
        ));
    }
    let source = Connection::open_with_flags(&path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let check: String = source.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
    if check != "ok" {
        return Err(AppError::Validation(
            "Backup SQLite gagal integrity_check.".into(),
        ));
    }
    let ver: i64 = source.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    if ver != 2 && ver != 3 {
        return Err(AppError::Validation(
            "Versi backup tidak cocok dengan skema saat ini.".into(),
        ));
    }
    let table_count:i64=source.query_row("SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('accounts','journals','journal_entries','app_settings')",[],|r|r.get(0))?;
    if table_count != 4 {
        return Err(AppError::Validation(
            "Backup tidak memiliki tabel AccuPro lengkap.".into(),
        ));
    }
    let bad: Option<String> = source
        .query_row("PRAGMA foreign_key_check", [], |r| r.get(0))
        .optional()?;
    if bad.is_some() {
        return Err(AppError::Validation(
            "Backup memiliki relasi database rusak.".into(),
        ));
    }
    // Preserve local license watermark and clock across financial restore.
    let license_before = crate::repositories::license_repo::get(c)?;
    // Keep a pre-restore snapshot first; online SQLite backup copies WAL-consistent pages.
    backup_database(c, storage)?;
    Backup::new(&source, c)?.run_to_completion(100, Duration::from_millis(25), None)?;
    c.execute_batch("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;")?;
    crate::db::schema::run_migrations(c)?;
    // Never re-import an older license state / clock through a financial backup.
    c.execute("DELETE FROM license_state", [])?;
    if let Some(state) = license_before {
        crate::repositories::license_repo::save(c, &state)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        db,
        models::{CreateEntryPayload, CreateJournalPayload, JournalFilter},
        services::accounting_service,
    };
    #[test]
    fn restore_v2_preserves_license_watermark_and_financial_rows() {
        use crate::{models::LicenseState, repositories::license_repo};
        let root = std::env::temp_dir().join(format!("accupro-v2-{}", Uuid::new_v4()));
        let storage = root.join("custom");
        fs::create_dir_all(&storage).unwrap();
        let mut c = db::open_database(&root.join("main.db")).unwrap();
        let accounts = accounting_service::get_accounts(&c).unwrap();
        let cash = accounts
            .iter()
            .find(|a| a.code == "1101")
            .unwrap()
            .id
            .clone();
        let revenue = accounts
            .iter()
            .find(|a| a.code == "4101")
            .unwrap()
            .id
            .clone();
        c.execute("INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES('j1','ref1','2026-11-30','lama','2026-11-30')",[]).unwrap();
        c.execute("INSERT INTO journal_entries(id,journal_id,account_id,debit,credit) VALUES('e1','j1',?1,100,0)",[cash]).unwrap();
        c.execute("INSERT INTO journal_entries(id,journal_id,account_id,debit,credit) VALUES('e2','j1',?1,0,100)",[revenue]).unwrap();
        let old = storage.join("accupro-backup-v2.db");
        {
            let mut dest = Connection::open(&old).unwrap();
            Backup::new(&c, &mut dest)
                .unwrap()
                .run_to_completion(100, Duration::from_millis(25), None)
                .unwrap();
        }
        {
            let old_c = Connection::open(&old).unwrap();
            old_c.execute_batch("DROP TABLE license_state; CREATE TABLE local_session(id INTEGER); PRAGMA user_version=2;").unwrap();
        }
        license_repo::save(
            &c,
            &LicenseState {
                license_token: "".into(),
                license_id: "".into(),
                device_id: "AP-A1234567".into(),
                issued_at: 99,
                expires_at: 100,
                last_seen_at: 123456,
                activated_at: 0,
            },
        )
        .unwrap();
        restore_database(&mut c, &storage, "accupro-backup-v2.db").unwrap();
        assert_eq!(license_repo::get(&c).unwrap().unwrap().issued_at, 99);
        assert_eq!(license_repo::get(&c).unwrap().unwrap().last_seen_at, 123456);
        assert_eq!(
            accounting_service::get_journals(&c, JournalFilter::default())
                .unwrap()
                .len(),
            1
        );
        let table: i64 = c
            .query_row(
                "SELECT count(*) FROM sqlite_master WHERE name='local_session'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(table, 0);
        let version: i64 = c
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(version, 3);
        drop(c);
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn backup_restores_wal_and_rejects_bad_files() {
        let root = std::env::temp_dir().join(format!("accupro-backup-{}", Uuid::new_v4()));
        let mut c = db::open_database(&root.join("main.db")).unwrap();
        let accounts = accounting_service::get_accounts(&c).unwrap();
        let kas = &accounts.iter().find(|a| a.code == "1101").unwrap().id;
        let income = &accounts.iter().find(|a| a.code == "4101").unwrap().id;
        let make = |amount| CreateJournalPayload {
            transaction_date: "2026-11-30".into(),
            description: "Uji".into(),
            entries: vec![
                CreateEntryPayload {
                    account_id: kas.clone(),
                    debit: amount,
                    credit: 0,
                    memo: None,
                },
                CreateEntryPayload {
                    account_id: income.clone(),
                    debit: 0,
                    credit: amount,
                    memo: None,
                },
            ],
        };
        accounting_service::create_journal(&c, make(100)).unwrap();
        let name = backup_database(&c, &root.join("custom")).unwrap();
        accounting_service::create_journal(&c, make(200)).unwrap();
        assert_eq!(
            accounting_service::get_journals(&c, JournalFilter::default())
                .unwrap()
                .len(),
            2
        );
        assert!(restore_database(&mut c, &root.join("custom"), "../main.db").is_err());
        restore_database(&mut c, &root.join("custom"), &name).unwrap();
        assert_eq!(
            accounting_service::get_journals(&c, JournalFilter::default())
                .unwrap()
                .len(),
            1
        );
        drop(c);
        std::fs::remove_dir_all(root).unwrap();
    }
}

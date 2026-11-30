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
/// Copy old external-file backups into private storage without removing the originals.
/// Validate SQLite integrity before exposing a migrated file to restore UI.
pub fn migrate_legacy_backups(legacy: &Path, private: &Path) -> Result<usize, AppError> {
    fs::create_dir_all(private)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(private, fs::Permissions::from_mode(0o700))?;
    }
    if !legacy.exists() || legacy == private {
        return Ok(0);
    }
    if !fs::symlink_metadata(legacy)?.file_type().is_dir() {
        return Ok(0);
    }
    let mut migrated = 0;
    for entry in fs::read_dir(legacy)? {
        let entry = entry?;
        if !entry.file_type()?.is_file() {
            continue;
        } // symlinks are never followed
        let name = entry.file_name();
        let Some(s) = name.to_str() else {
            continue;
        };
        if !s.starts_with("accupro-backup-")
            || !s.ends_with(".db")
            || s.len() > 120
            || !s
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
        {
            continue;
        }
        let dest = private.join(s);
        if dest.exists() {
            continue;
        }
        let Ok(src) = Connection::open_with_flags(entry.path(), OpenFlags::SQLITE_OPEN_READ_ONLY)
        else {
            continue;
        };
        let Ok(check) = src.query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))
        else {
            continue;
        };
        if check != "ok" {
            continue;
        } // leave damaged original untouched
        let Ok(version) = src.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0)) else {
            continue;
        };
        if !(2..=4).contains(&version) {
            continue;
        }
        let temp = private.join(format!(".import-{}", Uuid::new_v4()));
        let copied = (|| -> Result<(), AppError> {
            fs::copy(entry.path(), &temp)?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                fs::set_permissions(&temp, fs::Permissions::from_mode(0o600))?;
            }
            let file = fs::OpenOptions::new().read(true).open(&temp)?;
            file.sync_all()?;
            let target = Connection::open_with_flags(&temp, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
            let result: String = target.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
            if result != "ok" {
                return Err(AppError::Validation("Salinan backup rusak.".into()));
            }
            fs::rename(&temp, dest)?;
            Ok(())
        })();
        if let Err(e) = copied {
            let _ = fs::remove_file(temp);
            return Err(e);
        }
        migrated += 1;
    }
    Ok(migrated)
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
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&target, fs::Permissions::from_mode(0o600))?;
        }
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
    if !(2..=4).contains(&ver) {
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
    let security_before: Option<(String,String,i64,i64,i64)> = c.query_row(
        "SELECT pin_hash,recovery_hash,failed_attempts,lock_until,biometric_enabled FROM security_state WHERE id=1", [],
        |r| Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?,r.get(4)?))
    ).optional()?;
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
    // A financial restore cannot reset a PIN or import a different device's PIN.
    c.execute("DELETE FROM security_state", [])?;
    if let Some((pin, recovery, failed, until, biometric)) = security_before {
        c.execute("INSERT INTO security_state(id,pin_hash,recovery_hash,failed_attempts,lock_until,biometric_enabled) VALUES(1,?1,?2,?3,?4,?5)", rusqlite::params![pin,recovery,failed,until,biometric])?;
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
    fn migrates_legacy_backup_into_private_folder_without_deleting_original() {
        let root = std::env::temp_dir().join(format!("accupro-internal-backup-{}", Uuid::new_v4()));
        let old = root.join("custom");
        let new = root.join("private/backups");
        let c = db::open_database(&root.join("main.db")).unwrap();
        let filename = backup_database(&c, &old).unwrap();
        fs::write(
            old.join("accupro-backup-corrupt.db"),
            b"not a SQLite backup",
        )
        .unwrap();
        assert_eq!(migrate_legacy_backups(&old, &new).unwrap(), 1);
        assert!(new.join(&filename).exists());
        assert!(old.join(&filename).exists()); // no data loss on interrupted migration
        assert!(!new.join("accupro-backup-corrupt.db").exists());
        assert_eq!(migrate_legacy_backups(&old, &new).unwrap(), 0);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                fs::metadata(&new).unwrap().permissions().mode() & 0o777,
                0o700
            );
            assert_eq!(
                fs::metadata(new.join(&filename))
                    .unwrap()
                    .permissions()
                    .mode()
                    & 0o777,
                0o600
            );
        }
        drop(c);
        fs::remove_dir_all(root).unwrap();
    }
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
        let session = crate::services::security_service::SecuritySession::default();
        let recovery = crate::services::security_service::setup(&c, &session, "739152", 100)
            .unwrap()
            .recovery_code;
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
        session.lock();
        assert!(
            crate::services::security_service::unlock_pin(&c, &session, "739152", 101)
                .unwrap()
                .unlocked
        );
        assert!(
            crate::services::security_service::reset_pin(&c, &session, &recovery, "839152", 101)
                .unwrap()
                .unlocked
        );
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
        assert_eq!(version, 4);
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

//! SQLCipher live database. Never write new plaintext SQLite files to disk.
use super::schema;
use crate::error::AppError;
use rusqlite::{Connection, OpenFlags};
use std::{fs, path::Path, time::Duration};
use uuid::Uuid;

fn set_key(c: &Connection, key: &str) -> Result<(), AppError> {
    if key.len() != 64 || !key.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err(AppError::Validation("Kunci SQLCipher tidak valid".into()));
    }
    c.execute_batch(&format!("PRAGMA key = \"x'{}'\";", key))?;
    Ok(())
}
fn open_keyed(path: &Path, key: &str) -> Result<Connection, AppError> {
    let c = Connection::open(path)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(path, fs::Permissions::from_mode(0o600))?;
    }
    set_key(&c, key)?;
    // A wrong or missing key fails on the first read, never silently creates another DB.
    c.query_row("SELECT count(*) FROM sqlite_master",[],|r|r.get::<_,i64>(0))
        .map_err(|_|AppError::Validation("Database terenkripsi tidak dapat dibuka; kunci tidak cocok. Jangan hapus data, pulihkan backup.".into()))?;
    c.busy_timeout(Duration::from_secs(5))?;
    c.execute_batch("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;")?;
    Ok(c)
}
fn is_plain(path: &Path) -> Result<bool, AppError> {
    if !path.exists() {
        return Ok(false);
    }
    use std::io::Read;
    let mut f = fs::File::open(path)?;
    let mut header = [0u8; 16];
    let n = f.read(&mut header)?;
    Ok(n == 16 && &header == b"SQLite format 3\0")
}
/// Migrate an existing plaintext v1–v4 DB without mutating it until the encrypted
/// candidate passes integrity and schema checks. WAL is read through SQLite's live connection.
/// Old plaintext files are removed only after encrypted replacement opens successfully;
/// historical filesystem copies cannot be guaranteed erased from flash.
pub fn open_encrypted_database(path: &Path, key: &str) -> Result<Connection, AppError> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    recover_interrupted_migration(path, key)?;
    if is_plain(path)? {
        migrate_plain(path, key)?;
    }
    let c = open_keyed(path, key)?;
    schema::run_migrations(&c)?;
    let check: String = c.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
    if check != "ok" {
        return Err(AppError::Validation(
            "Integritas database terenkripsi gagal.".into(),
        ));
    }
    Ok(c)
}
fn recover_interrupted_migration(path: &Path, key: &str) -> Result<(), AppError> {
    let Some(parent) = path.parent() else {
        return Ok(());
    };
    let prefix = format!(
        "{}.plaintext-migration-",
        path.file_stem().unwrap_or_default().to_string_lossy()
    );
    let pending = fs::read_dir(parent)?
        .filter_map(|entry| entry.ok())
        .filter(|entry| {
            entry.file_name().to_string_lossy().starts_with(&prefix)
                && entry.file_name().to_string_lossy().ends_with(".pending")
        })
        .map(|entry| entry.path())
        .collect::<Vec<_>>();
    if pending.len() > 1 {
        return Err(AppError::Validation(
            "Ditemukan beberapa migrasi tertunda; diperlukan pemulihan manual.".into(),
        ));
    }
    if let Some(old) = pending.first() {
        if !path.exists() {
            fs::rename(old, path)?;
        } else {
            // Never discard the old plaintext copy unless the replacement opens with
            // its device key and passes an integrity check.
            let c = open_keyed(path, key)?;
            let status: String = c.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
            if status != "ok" {
                return Err(AppError::Validation(
                    "Migrasi tertunda rusak; data lama tidak dihapus.".into(),
                ));
            }
            drop(c);
            fs::remove_file(old)?;
        }
    }
    Ok(())
}
fn migrate_plain(path: &Path, key: &str) -> Result<(), AppError> {
    let source = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    let version: i64 = source.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    if !(1..=4).contains(&version) {
        return Err(AppError::Validation(
            "Versi database lama tidak dikenal.".into(),
        ));
    }
    let check: String = source.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
    if check != "ok" {
        return Err(AppError::Validation(
            "Database lama rusak; migrasi dibatalkan.".into(),
        ));
    }
    let temporary = path.with_extension(format!("encrypted-{}.tmp", Uuid::new_v4()));
    let result = (|| -> Result<(), AppError> {
        // The source was opened READ_WRITE (not CREATE), so create the candidate first.
        let mut options = fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        options.open(&temporary)?;
        // sqlcipher_export re-encrypts pages; SQLite backup() would copy raw pages.
        source.execute(
            "ATTACH DATABASE ?1 AS encrypted KEY ?2",
            rusqlite::params![temporary.to_string_lossy().as_ref(), format!("x'{key}'")],
        )?;
        let export: Result<(), AppError> = (|| {
            source.query_row("SELECT sqlcipher_export('encrypted')", [], |_| Ok(()))?;
            source.execute_batch(&format!("PRAGMA encrypted.user_version={version};"))?;
            Ok(())
        })();
        let detach = source.execute_batch("DETACH DATABASE encrypted;");
        export?;
        detach?;
        {
            let candidate = open_keyed(&temporary, key)?;
            schema::run_migrations(&candidate)?;
            let state: String = candidate.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
            if state != "ok" {
                return Err(AppError::Validation(
                    "Migrasi terenkripsi tidak valid.".into(),
                ));
            }
            let fk: Option<String> = candidate
                .query_row("PRAGMA foreign_key_check", [], |r| r.get(0))
                .optional()?;
            if fk.is_some() {
                return Err(AppError::Validation("Relasi migrasi tidak valid.".into()));
            }
            candidate.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")?;
        }
        fs::File::open(&temporary)?.sync_all()?;
        // The old plaintext WAL must never be replayed against the new encrypted
        // filename. Flush it to the old main file before closing, then remove the
        // now-empty sidecars before any rename; a crash still leaves a complete
        // plaintext main file to recover or migrate again.
        source.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")?;
        drop(source);
        for suffix in ["-wal", "-shm"] {
            let sidecar = format!("{}{suffix}", path.display());
            if let Err(e) = fs::remove_file(sidecar) {
                if e.kind() != std::io::ErrorKind::NotFound {
                    return Err(e.into());
                }
            }
        }
        let pending =
            path.with_extension(format!("plaintext-migration-{}.pending", Uuid::new_v4()));
        fs::rename(path, &pending)?;
        if let Err(e) = fs::rename(&temporary, path) {
            let _ = fs::rename(&pending, path);
            return Err(e.into());
        }
        if open_keyed(path, key).is_err() {
            let _ = fs::rename(path, &temporary);
            let _ = fs::rename(&pending, path);
            return Err(AppError::Validation(
                "Verifikasi setelah migrasi gagal; database asli dikembalikan.".into(),
            ));
        }
        // Remove old WAL/SHM only after source is closed and replacement verified.
        for sidecar in [
            format!("{}-wal", pending.display()),
            format!("{}-shm", pending.display()),
            format!("{}-wal", path.display()),
            format!("{}-shm", path.display()),
        ] {
            let _ = fs::remove_file(sidecar);
        }
        fs::remove_file(pending)?;
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}

use rusqlite::OptionalExtension;
#[cfg(test)]
mod tests {
    use super::*;
    use crate::{db, models::JournalFilter, services::accounting_service};
    #[test]
    fn migrates_with_a_crash_left_plaintext_wal_without_replaying_it_on_ciphertext() {
        let root = std::env::temp_dir().join(format!("accupro-wal-{}", Uuid::new_v4()));
        fs::create_dir_all(&root).unwrap();
        let path = root.join("accounting.sqlite3");
        let stale_wal = {
            let c = db::open_database(&path).unwrap();
            c.execute_batch("PRAGMA wal_autocheckpoint=0;").unwrap();
            c.execute("INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES('j','wal-ref','2026-11-30','FROM-WAL','2026-11-30')",[]).unwrap();
            fs::read(format!("{}-wal", path.display())).unwrap()
        };
        // Simulate an unclean shutdown after the WAL was written. A normal
        // close checkpoints it; restoring the stale sidecar exercises cleanup.
        fs::write(format!("{}-wal", path.display()), stale_wal).unwrap();
        let key = "a".repeat(64);
        let c = open_encrypted_database(&path, &key).unwrap();
        assert_eq!(
            accounting_service::get_journals(&c, JournalFilter::default())
                .unwrap()
                .len(),
            1
        );
        drop(c);
        assert!(!fs::read(&path).unwrap().starts_with(b"SQLite format 3\0"));
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn resumes_interrupted_swap_without_creating_empty_database() {
        let root = std::env::temp_dir().join(format!("accupro-pending-{}", Uuid::new_v4()));
        fs::create_dir_all(&root).unwrap();
        let path = root.join("accounting.sqlite3");
        {
            let old = crate::db::open_database(&path).unwrap();
            old.execute("INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES('j','ref','2026-11-30','preserved','2026-11-30')",[]).unwrap();
        }
        let pending = path.with_extension("plaintext-migration-recovery.pending");
        fs::rename(&path, &pending).unwrap();
        let key = "a".repeat(64);
        let c = open_encrypted_database(&path, &key).unwrap();
        assert_eq!(
            accounting_service::get_journals(&c, JournalFilter::default())
                .unwrap()
                .len(),
            1
        );
        assert!(!pending.exists());
        assert!(!fs::read(&path).unwrap().starts_with(b"SQLite format 3\0"));
        drop(c);
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn encrypts_plaintext_with_wal_and_rejects_wrong_key() {
        let root = std::env::temp_dir().join(format!("accupro-cipher-{}", Uuid::new_v4()));
        fs::create_dir_all(&root).unwrap();
        let path = root.join("accounting.sqlite3");
        {
            let c = db::open_database(&path).unwrap();
            c.execute("INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES('j','ref','2026-11-30','keuangan','2026-11-30')",[]).unwrap();
            let license = crate::models::LicenseState {
                license_token: "old-device-token".into(),
                license_id: "old-license".into(),
                device_id: "AP-1234ABCD".into(),
                issued_at: 100,
                expires_at: 200,
                last_seen_at: 150,
                activated_at: 100,
            };
            crate::repositories::license_repo::save(&c, &license).unwrap();
            let session = crate::services::security_service::SecuritySession::default();
            crate::services::security_service::setup(&c, &session, "839251", 160).unwrap();
        }
        let key = "a".repeat(64);
        let c = open_encrypted_database(&path, &key).unwrap();
        assert_eq!(
            accounting_service::get_journals(&c, JournalFilter::default())
                .unwrap()
                .len(),
            1
        );
        let migrated_license = crate::repositories::license_repo::get(&c).unwrap().unwrap();
        assert_eq!(migrated_license.device_id, "AP-1234ABCD");
        assert_eq!(migrated_license.last_seen_at, 150);
        let session = crate::services::security_service::SecuritySession::default();
        assert!(
            crate::services::security_service::unlock_pin(&c, &session, "839251", 161)
                .unwrap()
                .unlocked
        );
        let bytes = fs::read(&path).unwrap();
        assert_ne!(&bytes[..16], b"SQLite format 3\0");
        assert!(!bytes.windows(b"keuangan".len()).any(|s| s == b"keuangan"));
        drop(c);
        assert!(open_encrypted_database(&path, &"b".repeat(64)).is_err());
        assert_eq!(
            accounting_service::get_journals(
                &open_encrypted_database(&path, &key).unwrap(),
                JournalFilter::default()
            )
            .unwrap()
            .len(),
            1
        );
        fs::remove_dir_all(root).unwrap();
    }
}

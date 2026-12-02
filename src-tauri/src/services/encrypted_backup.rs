//! Authenticated, device-bound internal backups: SQLite rows are serialized only in RAM.
//! No raw SQLite or JSON backup is written to disk by this module.
use crate::error::AppError;
use aes_gcm::{Aes256Gcm, KeyInit, Nonce, aead::Aead};
use rand::{RngCore, rngs::OsRng};
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{fs, io::Write, path::Path};
use uuid::Uuid;
const MAGIC: &[u8; 12] = b"ACCUPRO20DB!";
const MAX_SIZE: usize = 150_000_000;

#[derive(Clone)]
pub struct DatabaseKey(pub String);
#[derive(Serialize, Deserialize)]
struct Snapshot {
    format: String,
    accounts: Vec<(String, String, String, String, String, i64)>,
    journals: Vec<(String, String, String, String, String)>,
    entries: Vec<(String, String, String, i64, i64, Option<String>)>,
    settings: Vec<(String, String)>,
}
fn cipher(key: &str) -> Result<Aes256Gcm, AppError> {
    let raw =
        hex::decode(key).map_err(|_| AppError::Validation("Kunci database tidak valid.".into()))?;
    if raw.len() != 32 {
        return Err(AppError::Validation("Kunci database tidak valid.".into()));
    }
    let derived = Sha256::digest([b"accupro-internal-backup-v20:".as_slice(), &raw].concat());
    Ok(Aes256Gcm::new_from_slice(&derived).expect("SHA256 selalu 32 byte"))
}
pub(crate) fn snapshot(c: &Connection) -> Result<Vec<u8>, AppError> {
    let accounts = c
        .prepare(
            "SELECT id,code,name,category,normal_balance,is_active FROM accounts ORDER BY code",
        )?
        .query_map([], |r| {
            Ok((
                r.get(0)?,
                r.get(1)?,
                r.get(2)?,
                r.get(3)?,
                r.get(4)?,
                r.get(5)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    let journals=c.prepare("SELECT id,reference_no,transaction_date,description,created_at FROM journals ORDER BY id")?
        .query_map([],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?,r.get(4)?)))?.collect::<Result<Vec<_>,_>>()?;
    let entries = c
        .prepare(
            "SELECT id,journal_id,account_id,debit,credit,memo FROM journal_entries ORDER BY id",
        )?
        .query_map([], |r| {
            Ok((
                r.get(0)?,
                r.get(1)?,
                r.get(2)?,
                r.get(3)?,
                r.get(4)?,
                r.get(5)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    let settings = c
        .prepare("SELECT key,value FROM app_settings ORDER BY key")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<Result<Vec<_>, _>>()?;
    let data = serde_json::to_vec(&Snapshot {
        format: "accupro-v20-financial-snapshot".into(),
        accounts,
        journals,
        entries,
        settings,
    })
    .map_err(|_| AppError::Validation("Gagal membuat snapshot backup.".into()))?;
    if data.len() > MAX_SIZE {
        return Err(AppError::Validation("Backup melebihi batas 150 MB.".into()));
    }
    Ok(data)
}
fn parse(data: &[u8]) -> Result<Snapshot, AppError> {
    if data.len() > MAX_SIZE {
        return Err(AppError::Validation("Backup melebihi batas ukuran.".into()));
    }
    let s: Snapshot = serde_json::from_slice(data)
        .map_err(|_| AppError::Validation("Isi backup rusak.".into()))?;
    if s.format != "accupro-v20-financial-snapshot" {
        return Err(AppError::Validation("Format backup tidak dikenal.".into()));
    }
    Ok(s)
}
pub fn backup(c: &Connection, storage: &Path, key: &str) -> Result<String, AppError> {
    fs::create_dir_all(storage)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(storage, fs::Permissions::from_mode(0o700))?;
    }
    let filename = format!(
        "accupro-secure-backup-{}-{}.apbak",
        chrono::Utc::now().format("%Y%m%dT%H%M%SZ"),
        Uuid::new_v4()
    );
    let mut nonce = [0u8; 12];
    OsRng.fill_bytes(&mut nonce);
    let content = snapshot(c)?;
    let sealed = cipher(key)?
        .encrypt(Nonce::from_slice(&nonce), content.as_ref())
        .map_err(|_| AppError::Validation("Gagal mengenkripsi backup.".into()))?;
    let temp = storage.join(format!(".backup-{}.tmp", Uuid::new_v4()));
    let result = (|| -> Result<(), AppError> {
        let mut options = fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut f = options.open(&temp)?;
        f.write_all(MAGIC)?;
        f.write_all(&nonce)?;
        f.write_all(&sealed)?;
        f.sync_all()?;
        fs::rename(&temp, storage.join(&filename))?;
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result?;
    Ok(filename)
}
pub fn restore(
    c: &mut Connection,
    storage: &Path,
    filename: &str,
    key: &str,
) -> Result<(), AppError> {
    if !filename.starts_with("accupro-secure-backup-")
        || !filename.ends_with(".apbak")
        || filename.len() > 130
        || !filename
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
    {
        return Err(AppError::Validation("Nama file backup tidak valid.".into()));
    }
    let path = storage.join(filename);
    let metadata = fs::symlink_metadata(&path)
        .map_err(|_| AppError::NotFound("Backup tidak ditemukan.".into()))?;
    if !metadata.file_type().is_file() || metadata.len() as usize > MAX_SIZE + 100 {
        return Err(AppError::Validation(
            "Backup bukan file biasa atau terlalu besar.".into(),
        ));
    }
    let blob = fs::read(path)?;
    if !blob.starts_with(MAGIC) || blob.len() < MAGIC.len() + 12 + 16 {
        return Err(AppError::Validation(
            "Format backup terenkripsi tidak valid.".into(),
        ));
    }
    let nonce = &blob[MAGIC.len()..MAGIC.len() + 12];
    let data = cipher(key)?
        .decrypt(Nonce::from_slice(nonce), &blob[MAGIC.len() + 12..])
        .map_err(|_| {
            AppError::Validation("Backup rusak atau kunci perangkat tidak cocok.".into())
        })?;
    apply_snapshot(c, storage, key, &data)
}

pub(crate) fn apply_snapshot(
    c: &mut Connection,
    storage: &Path,
    key: &str,
    data: &[u8],
) -> Result<(), AppError> {
    let snapshot = parse(data)?;
    // Safety copy is also encrypted. Restore is a single transaction, preserving license,
    // PIN, recovery code, anti-rollback clock and the local device identity.
    backup(c, storage, key)?;
    let tx = c.transaction()?;
    tx.execute_batch("DELETE FROM journal_entries; DELETE FROM journals; DELETE FROM accounts; DELETE FROM app_settings;")?;
    for (id, code, name, category, normal, active) in snapshot.accounts {
        tx.execute("INSERT INTO accounts(id,code,name,category,normal_balance,is_active) VALUES(?1,?2,?3,?4,?5,?6)",params![id,code,name,category,normal,active])?;
    }
    for (id, reference, date, description, created) in snapshot.journals {
        tx.execute("INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES(?1,?2,?3,?4,?5)",params![id,reference,date,description,created])?;
    }
    for (id, journal, account, debit, credit, memo) in snapshot.entries {
        tx.execute("INSERT INTO journal_entries(id,journal_id,account_id,debit,credit,memo) VALUES(?1,?2,?3,?4,?5,?6)",params![id,journal,account,debit,credit,memo])?;
    }
    for (key, value) in snapshot.settings {
        tx.execute(
            "INSERT INTO app_settings(key,value) VALUES(?1,?2)",
            params![key, value],
        )?;
    }
    tx.commit()?;
    Ok(())
}
pub fn list(storage: &Path) -> Result<Vec<String>, AppError> {
    if !storage.exists() {
        return Ok(vec![]);
    }
    let mut names = vec![];
    for file in fs::read_dir(storage)? {
        let f = file?;
        if !f.file_type()?.is_file() {
            continue;
        }
        let n = f.file_name().to_string_lossy().into_owned();
        if n.starts_with("accupro-secure-backup-") && n.ends_with(".apbak") {
            names.push(n)
        }
    }
    names.sort();
    Ok(names)
}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::{db, models::JournalFilter, services::accounting_service};
    #[test]
    fn invalid_snapshot_rolls_back_existing_financial_rows() {
        let root = std::env::temp_dir().join(format!("accupro-rollback-{}", Uuid::new_v4()));
        let storage = root.join("backups");
        let key = "d".repeat(64);
        let mut c = db::open_encrypted_database(&root.join("main.sqlite3"), &key).unwrap();
        c.execute("INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES('original','ref','2026-11-30','KEEP-ME','2026-11-30')",[]).unwrap();
        let mut bad: Snapshot = serde_json::from_slice(&snapshot(&c).unwrap()).unwrap();
        bad.journals.clear();
        bad.entries.push((
            "invalid".into(),
            "no-such-journal".into(),
            "no-such-account".into(),
            100,
            0,
            None,
        ));
        assert!(
            apply_snapshot(&mut c, &storage, &key, &serde_json::to_vec(&bad).unwrap()).is_err()
        );
        let restored = accounting_service::get_journals(&c, JournalFilter::default()).unwrap();
        assert_eq!(restored.len(), 1);
        assert_eq!(restored[0].description, "KEEP-ME");
        assert_eq!(list(&storage).unwrap().len(), 1);
        drop(c);
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn backup_is_not_raw_and_rejects_tampering_and_wrong_key() {
        let root = std::env::temp_dir().join(format!("accupro-backup-secure-{}", Uuid::new_v4()));
        let storage = root.join("backups");
        let key = "c".repeat(64);
        let mut c = db::open_encrypted_database(&root.join("main.sqlite3"), &key).unwrap();
        c.execute("INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES('j','ref','2026-11-30','RAHASIA-321','2026-11-30')",[]).unwrap();
        let session = crate::services::security_service::SecuritySession::default();
        crate::services::security_service::setup(&c, &session, "739152", 100).unwrap();
        let name = backup(&c, &storage, &key).unwrap();
        let original = fs::read(storage.join(&name)).unwrap();
        assert!(!original.starts_with(b"SQLite format 3\0"));
        assert!(!original.windows(11).any(|part| part == b"RAHASIA-321"));
        c.execute("DELETE FROM journals", []).unwrap();
        assert!(restore(&mut c, &storage, &name, &"b".repeat(64)).is_err());
        let mut corrupt = original.clone();
        *corrupt.last_mut().unwrap() ^= 1;
        fs::write(storage.join(&name), corrupt).unwrap();
        assert!(restore(&mut c, &storage, &name, &key).is_err());
        fs::write(storage.join(&name), original).unwrap();
        restore(&mut c, &storage, &name, &key).unwrap();
        assert_eq!(
            accounting_service::get_journals(&c, JournalFilter::default())
                .unwrap()
                .len(),
            1
        );
        session.lock();
        assert!(
            crate::services::security_service::unlock_pin(&c, &session, "739152", 101)
                .unwrap()
                .unlocked
        );
        drop(c);
        fs::remove_dir_all(root).unwrap();
    }
}

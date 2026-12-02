//! Portable, authenticated financial backup encrypted with a fresh high-entropy code.
//! Device-bound license/PIN/clock are NEVER imported from another phone.
use crate::{error::AppError, services::encrypted_backup};
use aes_gcm::{Aes256Gcm, KeyInit, Nonce, aead::Aead};
use argon2::Argon2;
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use rand::{RngCore, rngs::OsRng};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::path::Path;
const MAGIC: &[u8; 11] = b"ACCUPORT20!";
const MAX_PORTABLE: usize = 16_000_000;
#[derive(Debug, Serialize, Deserialize)]
pub struct PortableExport {
    pub filename: String,
    pub recovery_code: String,
    pub encrypted_data: String,
}
fn key(code: &str, salt: &[u8]) -> Result<Aes256Gcm, AppError> {
    if code.len() != 24
        || !code
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"_-".contains(&b))
        || salt.len() != 16
    {
        return Err(AppError::Validation(
            "Kode pemulihan backup tidak valid.".into(),
        ));
    }
    let mut derived = [0u8; 32];
    Argon2::default()
        .hash_password_into(code.as_bytes(), salt, &mut derived)
        .map_err(|_| AppError::Validation("Derivasi kunci backup gagal.".into()))?;
    Ok(Aes256Gcm::new_from_slice(&derived).expect("Argon2 selalu menghasilkan 32 byte"))
}
pub fn export(c: &Connection) -> Result<PortableExport, AppError> {
    let content = encrypted_backup::snapshot(c)?;
    if content.len() > MAX_PORTABLE {
        return Err(AppError::Validation(
            "Ekspor portabel saat ini dibatasi 16 MB.".into(),
        ));
    }
    let mut code_bytes = [0u8; 18];
    let mut salt = [0u8; 16];
    let mut nonce = [0u8; 12];
    OsRng.fill_bytes(&mut code_bytes);
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce);
    let recovery_code = URL_SAFE_NO_PAD.encode(code_bytes);
    let encrypted = key(&recovery_code, &salt)?
        .encrypt(Nonce::from_slice(&nonce), content.as_ref())
        .map_err(|_| AppError::Validation("Gagal mengenkripsi ekspor.".into()))?;
    let mut bytes = Vec::with_capacity(MAGIC.len() + salt.len() + nonce.len() + encrypted.len());
    bytes.extend_from_slice(MAGIC);
    bytes.extend_from_slice(&salt);
    bytes.extend_from_slice(&nonce);
    bytes.extend_from_slice(&encrypted);
    Ok(PortableExport {
        filename: format!(
            "accupro-portable-{}.apbak",
            chrono::Utc::now().format("%Y%m%dT%H%M%SZ")
        ),
        recovery_code,
        encrypted_data: URL_SAFE_NO_PAD.encode(bytes),
    })
}
pub fn import(
    c: &mut Connection,
    storage: &Path,
    device_key: &str,
    encrypted_data: &str,
    code: &str,
) -> Result<(), AppError> {
    if encrypted_data.len() > MAX_PORTABLE * 2 {
        return Err(AppError::Validation(
            "Backup portabel terlalu besar.".into(),
        ));
    }
    let bytes = URL_SAFE_NO_PAD
        .decode(encrypted_data)
        .map_err(|_| AppError::Validation("File backup portabel rusak.".into()))?;
    if !bytes.starts_with(MAGIC) || bytes.len() < MAGIC.len() + 16 + 12 + 16 {
        return Err(AppError::Validation(
            "Format backup portabel tidak valid.".into(),
        ));
    }
    let salt = &bytes[MAGIC.len()..MAGIC.len() + 16];
    let nonce = &bytes[MAGIC.len() + 16..MAGIC.len() + 28];
    let plain = key(code, salt)?
        .decrypt(Nonce::from_slice(nonce), &bytes[MAGIC.len() + 28..])
        .map_err(|_| AppError::Validation("Kode pemulihan salah atau backup rusak.".into()))?;
    encrypted_backup::apply_snapshot(c, storage, device_key, &plain)
}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::{db, models::JournalFilter, services::accounting_service};
    #[test]
    fn cross_device_with_different_keystore_keys_preserves_target_license() {
        let dir = std::env::temp_dir().join(format!("accupro-portable-{}", uuid::Uuid::new_v4()));
        let first =
            db::open_encrypted_database(&dir.join("first.sqlite3"), &"a".repeat(64)).unwrap();
        first.execute("INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES('j','ref','2026-11-30','PORTABLE-SECRET','2026-11-30')",[]).unwrap();
        let exported = export(&first).unwrap();
        assert!(!exported.encrypted_data.contains("PORTABLE-SECRET"));
        let mut second =
            db::open_encrypted_database(&dir.join("second.sqlite3"), &"b".repeat(64)).unwrap();
        let local_license = crate::models::LicenseState {
            license_token: "new-device-token".into(),
            license_id: "new-device-license".into(),
            device_id: "AP-1234ABCD".into(),
            issued_at: 100,
            expires_at: 200,
            last_seen_at: 150,
            activated_at: 100,
        };
        crate::repositories::license_repo::save(&second, &local_license).unwrap();
        let session = crate::services::security_service::SecuritySession::default();
        crate::services::security_service::setup(&second, &session, "123456", 160).unwrap();
        let storage = dir.join("backups");
        assert!(
            import(
                &mut second,
                &storage,
                &"b".repeat(64),
                &exported.encrypted_data,
                "X23456789012345678901234"
            )
            .is_err()
        );
        assert!(
            accounting_service::get_journals(&second, JournalFilter::default())
                .unwrap()
                .is_empty()
        );
        import(
            &mut second,
            &storage,
            &"b".repeat(64),
            &exported.encrypted_data,
            &exported.recovery_code,
        )
        .unwrap();
        assert_eq!(
            accounting_service::get_journals(&second, JournalFilter::default())
                .unwrap()
                .len(),
            1
        );
        let saved = crate::repositories::license_repo::get(&second)
            .unwrap()
            .unwrap();
        assert_eq!(saved.device_id, local_license.device_id);
        assert_eq!(saved.last_seen_at, local_license.last_seen_at);
        assert!(
            crate::services::security_service::status(&second, &session, 160)
                .unwrap()
                .configured
        );
        drop(first);
        drop(second);
        std::fs::remove_dir_all(dir).unwrap();
    }
}

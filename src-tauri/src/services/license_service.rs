//! Offline license verification. No private key, network call, or Tauri dependency here.
#[cfg(feature = "native")]
pub use super::license_device::native_device_id;
use crate::{
    error::AppError,
    models::{LicensePayload, LicenseState, LicenseStatus},
    repositories::license_repo,
};
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use ed25519_dalek::{Signature, Signer, SigningKey, VerifyingKey};
use rusqlite::Connection;
use sha2::{Digest, Sha256};
use std::{fs, path::Path};
#[cfg(feature = "native")]
pub struct DeviceIdentity(pub String);

pub fn device_id(raw: &str) -> String {
    let digest = Sha256::digest(format!("accupro-v1{raw}").as_bytes());
    format!("AP-{}", hex::encode_upper(&digest[..4]))
}
pub fn dev_device_id(root: &Path) -> Result<String, AppError> {
    fs::create_dir_all(root)?;
    let path = root.join(".dev_device_id");
    if !path.exists() {
        use rand::RngCore;
        let mut bytes = [0u8; 32];
        rand::thread_rng().fill_bytes(&mut bytes);
        // create_new: avoid overwriting existing identity in concurrent startup.
        match fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
        {
            Ok(mut file) => {
                use std::io::Write;
                file.write_all(hex::encode(bytes).as_bytes())?;
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => (),
            Err(e) => return Err(e.into()),
        }
    }
    let raw = fs::read_to_string(path)?;
    if raw.trim().len() != 64 || hex::decode(raw.trim()).is_err() {
        return Err(AppError::Validation(
            "Identitas perangkat lokal rusak.".into(),
        ));
    }
    Ok(device_id(raw.trim()))
}
fn public_key() -> Result<VerifyingKey, AppError> {
    let value =
        option_env!("ACCU_PUBLIC_KEY_HEX").ok_or(AppError::License("PUBLIC_KEY_UNCONFIGURED"))?;
    let bytes = hex::decode(value).map_err(|_| AppError::License("PUBLIC_KEY_UNCONFIGURED"))?;
    let bytes: [u8; 32] = bytes
        .try_into()
        .map_err(|_| AppError::License("PUBLIC_KEY_UNCONFIGURED"))?;
    VerifyingKey::from_bytes(&bytes).map_err(|_| AppError::License("PUBLIC_KEY_UNCONFIGURED"))
}
pub fn sign(payload: &LicensePayload, key: &SigningKey) -> Result<String, AppError> {
    let data = serde_json::to_vec(payload).map_err(|_| AppError::License("INVALID_TOKEN"))?;
    let signature = key.sign(&data);
    Ok(format!(
        "{}.{}",
        URL_SAFE_NO_PAD.encode(data),
        URL_SAFE_NO_PAD.encode(signature.to_bytes())
    ))
}
pub fn verify(token: &str, key: &VerifyingKey) -> Result<LicensePayload, AppError> {
    if token.len() > 4096 {
        return Err(AppError::License("INVALID_TOKEN"));
    }
    let (data, sig) = token
        .split_once('.')
        .ok_or(AppError::License("INVALID_TOKEN"))?;
    if sig.contains('.') {
        return Err(AppError::License("INVALID_TOKEN"));
    }
    let data = URL_SAFE_NO_PAD
        .decode(data)
        .map_err(|_| AppError::License("INVALID_TOKEN"))?;
    let sig = URL_SAFE_NO_PAD
        .decode(sig)
        .map_err(|_| AppError::License("INVALID_TOKEN"))?;
    let sig = Signature::from_slice(&sig).map_err(|_| AppError::License("INVALID_TOKEN"))?;
    key.verify_strict(&data, &sig)
        .map_err(|_| AppError::License("INVALID_TOKEN"))?;
    let payload: LicensePayload =
        serde_json::from_slice(&data).map_err(|_| AppError::License("INVALID_TOKEN"))?;
    if payload.plan != "MONTHLY"
        || payload.license_id.is_empty()
        || payload.license_id.len() > 128
        || !valid_device_id(&payload.device_id)
        || payload.issued_at < 1
        || payload.expires_at <= payload.issued_at
    {
        return Err(AppError::License("INVALID_TOKEN"));
    }
    Ok(payload)
}
pub fn valid_device_id(id: &str) -> bool {
    id.len() == 11
        && id.starts_with("AP-")
        && id[3..]
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'A'..=b'F').contains(&b))
}
fn status(kind: &str, device: &str, state: Option<&LicenseState>, now: i64) -> LicenseStatus {
    LicenseStatus {
        status: kind.into(),
        device_id: device.into(),
        license_id: state.and_then(|s| {
            if s.license_token.is_empty() {
                None
            } else {
                Some(s.license_id.clone())
            }
        }),
        expires_at: state.and_then(|s| {
            if s.license_token.is_empty() {
                None
            } else {
                Some(s.expires_at)
            }
        }),
        days_remaining: state.and_then(|s| {
            if s.license_token.is_empty() {
                None
            } else {
                Some(
                    s.expires_at
                        .saturating_sub(now)
                        .max(0)
                        .saturating_add(86399)
                        / 86400,
                )
            }
        }),
        is_expiring_soon: kind == "ACTIVE"
            && state.is_some_and(|s| s.expires_at.saturating_sub(now) <= 5 * 86400),
    }
}
pub fn get_status_with_key(
    c: &Connection,
    device: &str,
    now: i64,
    key: Option<&VerifyingKey>,
) -> Result<LicenseStatus, AppError> {
    let saved = license_repo::get(c)?;
    let s = saved.as_ref();
    if s.is_some_and(|s| now < s.last_seen_at.saturating_sub(300)) {
        return Ok(status("CLOCK_TAMPERED", device, s, now));
    }
    if s.is_some() {
        license_repo::touch(c, now)?;
    }
    let Some(s) = s.filter(|s| !s.license_token.is_empty()) else {
        return Ok(status("UNACTIVATED", device, None, now));
    };
    let Some(key) = key else {
        return Ok(status("INVALID", device, Some(s), now));
    };
    let Ok(p) = verify(&s.license_token, key) else {
        return Ok(status("INVALID", device, Some(s), now));
    };
    if p.device_id != device
        || s.device_id != device
        || p.issued_at != s.issued_at
        || p.expires_at != s.expires_at
        || p.license_id != s.license_id
    {
        return Ok(status("INVALID", device, Some(s), now));
    }
    Ok(status(
        if now >= p.expires_at {
            "EXPIRED"
        } else {
            "ACTIVE"
        },
        device,
        Some(s),
        now,
    ))
}
pub fn get_status(c: &Connection, device: &str) -> Result<LicenseStatus, AppError> {
    get_status_with_key(
        c,
        device,
        chrono::Utc::now().timestamp(),
        public_key().ok().as_ref(),
    )
}
pub fn require_active(c: &Connection, device: &str) -> Result<(), AppError> {
    if get_status(c, device)?.status != "ACTIVE" {
        return Err(AppError::License("LICENSE_REQUIRED"));
    }
    Ok(())
}
pub fn activate_with_key(
    c: &Connection,
    device: &str,
    token: &str,
    now: i64,
    key: &VerifyingKey,
) -> Result<LicenseStatus, AppError> {
    let previous = license_repo::get(c)?;
    if previous
        .as_ref()
        .is_some_and(|s| now < s.last_seen_at.saturating_sub(300))
    {
        return Err(AppError::License("CLOCK_TAMPERED"));
    }
    let p = verify(token.trim(), key)?;
    if p.device_id != device {
        return Err(AppError::License("DEVICE_MISMATCH"));
    }
    if p.issued_at > now.saturating_add(300) {
        return Err(AppError::License("INVALID_TOKEN"));
    }
    if p.expires_at <= now {
        return Err(AppError::License("TOKEN_EXPIRED"));
    }
    if previous.as_ref().is_some_and(|s| {
        p.issued_at <= s.issued_at || (!s.license_token.is_empty() && p.expires_at <= s.expires_at)
    }) {
        return Err(AppError::License("TOKEN_ALREADY_USED"));
    }
    license_repo::save(
        c,
        &LicenseState {
            license_token: token.trim().into(),
            license_id: p.license_id,
            device_id: device.into(),
            issued_at: p.issued_at,
            expires_at: p.expires_at,
            last_seen_at: now.max(previous.as_ref().map_or(0, |s| s.last_seen_at)),
            activated_at: now,
        },
    )?;
    get_status_with_key(c, device, now, Some(key))
}
pub fn activate(c: &Connection, device: &str, token: &str) -> Result<LicenseStatus, AppError> {
    activate_with_key(
        c,
        device,
        token,
        chrono::Utc::now().timestamp(),
        &public_key()?,
    )
}
pub fn clear(c: &Connection, device: &str) -> Result<LicenseStatus, AppError> {
    if let Some(mut state) = license_repo::get(c)? {
        state.license_token.clear();
        state.license_id.clear();
        state.device_id = device.into();
        state.last_seen_at = state.last_seen_at.max(chrono::Utc::now().timestamp());
        license_repo::save(c, &state)?;
    }
    get_status(c, device)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{db, services::accounting_service};
    fn key() -> SigningKey {
        SigningKey::from_bytes(&[42; 32])
    } // test-only, NEVER operator key
    fn token(device: &str, issued: i64, expires: i64) -> String {
        sign(
            &LicensePayload {
                license_id: format!("test-{issued}"),
                device_id: device.into(),
                plan: "MONTHLY".into(),
                issued_at: issued,
                expires_at: expires,
            },
            &key(),
        )
        .unwrap()
    }
    #[test]
    fn verifies_signature_binding_replay_expiry_rollback_and_financial_data() {
        let c = db::in_memory().unwrap();
        let device = "AP-A1234567";
        let now = 1_800_000_000;
        let valid = token(device, now - 100, now + 10 * 86400);
        assert_eq!(
            get_status_with_key(&c, device, now, Some(&key().verifying_key()))
                .unwrap()
                .status,
            "UNACTIVATED"
        );
        assert!(verify(&format!("{valid}x"), &key().verifying_key()).is_err());
        assert_eq!(
            activate_with_key(&c, "AP-B1234567", &valid, now, &key().verifying_key())
                .unwrap_err()
                .code(),
            "DEVICE_MISMATCH"
        );
        assert_eq!(
            activate_with_key(&c, device, &valid, now, &key().verifying_key())
                .unwrap()
                .status,
            "ACTIVE"
        );
        assert_eq!(
            activate_with_key(&c, device, &valid, now, &key().verifying_key())
                .unwrap_err()
                .code(),
            "TOKEN_ALREADY_USED"
        );
        assert_eq!(
            get_status_with_key(&c, device, now + 5 * 86400, Some(&key().verifying_key()))
                .unwrap()
                .is_expiring_soon,
            true
        );
        assert_eq!(
            get_status_with_key(&c, device, now + 10 * 86400, Some(&key().verifying_key()))
                .unwrap()
                .status,
            "EXPIRED"
        );
        assert!(!accounting_service::get_accounts(&c).unwrap().is_empty());
        assert_eq!(
            get_status_with_key(&c, device, now, Some(&key().verifying_key()))
                .unwrap()
                .status,
            "CLOCK_TAMPERED"
        );
        assert_eq!(
            activate_with_key(
                &c,
                device,
                &token(device, now + 10, now + 20 * 86400),
                now,
                &key().verifying_key()
            )
            .unwrap_err()
            .code(),
            "CLOCK_TAMPERED"
        );
    }
    #[test]
    fn invalid_key_fails_closed_and_renewal_extends() {
        let c = db::in_memory().unwrap();
        let d = "AP-A1234567";
        let now = 1_800_000_000;
        assert_eq!(
            get_status_with_key(&c, d, now, None).unwrap().status,
            "UNACTIVATED"
        );
        activate_with_key(
            &c,
            d,
            &token(d, now - 1, now + 86400),
            now,
            &key().verifying_key(),
        )
        .unwrap();
        assert_eq!(
            get_status_with_key(&c, d, now, None).unwrap().status,
            "INVALID"
        );
        assert_eq!(
            activate_with_key(
                &c,
                d,
                &token(d, now, now + 86400),
                now,
                &key().verifying_key()
            )
            .unwrap_err()
            .code(),
            "TOKEN_ALREADY_USED"
        );
        assert_eq!(
            activate_with_key(
                &c,
                d,
                &token(d, now, now + 31 * 86400),
                now,
                &key().verifying_key()
            )
            .unwrap()
            .status,
            "ACTIVE"
        );
    }
}

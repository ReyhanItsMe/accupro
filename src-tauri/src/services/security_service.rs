//! Local app lock. PIN is an app/API gate, NOT database encryption.
use crate::{
    error::AppError,
    models::{RecoverySetup, SecurityStatus},
};
use argon2::{
    Argon2, PasswordHasher, PasswordVerifier,
    password_hash::{PasswordHash, SaltString},
};
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use rand::{RngCore, rngs::OsRng};
use rusqlite::{Connection, OptionalExtension, params};
use std::sync::atomic::{AtomicBool, Ordering};

#[derive(Default)]
pub struct SecuritySession(AtomicBool);
impl SecuritySession {
    pub fn is_unlocked(&self) -> bool {
        self.0.load(Ordering::SeqCst)
    }
    pub fn lock(&self) {
        self.0.store(false, Ordering::SeqCst);
    }
    fn unlock(&self) {
        self.0.store(true, Ordering::SeqCst);
    }
}
#[derive(Debug)]
struct Record {
    pin_hash: String,
    recovery_hash: String,
    failed: i64,
    lock_until: i64,
    biometric: bool,
}
fn record(c: &Connection) -> Result<Option<Record>, AppError> {
    Ok(c.query_row("SELECT pin_hash,recovery_hash,failed_attempts,lock_until,biometric_enabled FROM security_state WHERE id=1", [], |r| Ok(Record {
        pin_hash:r.get(0)?,recovery_hash:r.get(1)?,failed:r.get(2)?,lock_until:r.get(3)?,biometric:r.get::<_,i64>(4)? != 0,
    })).optional()?)
}
fn validate_pin(pin: &str) -> Result<(), AppError> {
    if (6..=12).contains(&pin.len()) && pin.bytes().all(|b| b.is_ascii_digit()) {
        Ok(())
    } else {
        Err(AppError::Validation("PIN harus 6–12 angka.".into()))
    }
}
fn hash(value: &str) -> Result<String, AppError> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(value.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|_| AppError::License("SECURITY_ERROR"))
}
fn matches(value: &str, stored: &str) -> bool {
    let Ok(hash) = PasswordHash::new(stored) else {
        return false;
    };
    Argon2::default()
        .verify_password(value.as_bytes(), &hash)
        .is_ok()
}
pub fn status(
    c: &Connection,
    session: &SecuritySession,
    now: i64,
) -> Result<SecurityStatus, AppError> {
    let saved = record(c)?;
    Ok(SecurityStatus {
        configured: saved.is_some(),
        unlocked: saved.is_some() && session.is_unlocked(),
        biometric_enabled: saved.as_ref().is_some_and(|r| r.biometric),
        retry_after_seconds: saved.map_or(0, |r| r.lock_until.saturating_sub(now).max(0)),
    })
}
pub fn require_unlocked(c: &Connection, session: &SecuritySession) -> Result<(), AppError> {
    // Security is opt-in. Once configured, enforce it on every protected backend call.
    if record(c)?.is_some() && !session.is_unlocked() {
        return Err(AppError::License("APP_LOCKED"));
    }
    Ok(())
}
/// Require a fresh PIN for sensitive actions only when the user enabled security.
pub fn confirm_sensitive_pin(
    c: &Connection,
    session: &SecuritySession,
    pin: &str,
    now: i64,
) -> Result<(), AppError> {
    require_unlocked(c, session)?;
    if record(c)?.is_some() {
        unlock_pin(c, session, pin, now)?;
    }
    Ok(())
}
pub fn setup(
    c: &Connection,
    session: &SecuritySession,
    pin: &str,
    now: i64,
) -> Result<RecoverySetup, AppError> {
    validate_pin(pin)?;
    if record(c)?.is_some() {
        return Err(AppError::License("PIN_ALREADY_SET"));
    }
    let mut bytes = [0u8; 18];
    OsRng.fill_bytes(&mut bytes);
    let recovery_code = URL_SAFE_NO_PAD.encode(bytes); // 24 random URL-safe chars, ~144 bits
    let pin_hash = hash(pin)?;
    let recovery_hash = hash(&recovery_code)?;
    c.execute(
        "INSERT INTO security_state(id,pin_hash,recovery_hash) VALUES(1,?1,?2)",
        params![pin_hash, recovery_hash],
    )?;
    session.unlock();
    Ok(RecoverySetup {
        status: status(c, session, now)?,
        recovery_code,
    })
}
pub fn unlock_pin(
    c: &Connection,
    session: &SecuritySession,
    pin: &str,
    now: i64,
) -> Result<SecurityStatus, AppError> {
    session.lock();
    let saved = record(c)?.ok_or(AppError::License("PIN_NOT_SET"))?;
    if now < saved.lock_until {
        return Err(AppError::License("PIN_RATE_LIMITED"));
    }
    if !matches(pin, &saved.pin_hash) {
        let attempts = saved.failed.saturating_add(1);
        let cooldown = if attempts >= 5 {
            60_i64.saturating_mul(1_i64 << (attempts - 5).min(6))
        } else {
            0
        };
        c.execute(
            "UPDATE security_state SET failed_attempts=?1,lock_until=?2 WHERE id=1",
            params![attempts, now.saturating_add(cooldown)],
        )?;
        return Err(AppError::License("INVALID_PIN"));
    }
    c.execute(
        "UPDATE security_state SET failed_attempts=0,lock_until=0 WHERE id=1",
        [],
    )?;
    session.unlock();
    status(c, session, now)
}
pub fn reset_pin(
    c: &Connection,
    session: &SecuritySession,
    recovery: &str,
    new_pin: &str,
    now: i64,
) -> Result<SecurityStatus, AppError> {
    validate_pin(new_pin)?;
    session.lock();
    let saved = record(c)?.ok_or(AppError::License("PIN_NOT_SET"))?;
    if !matches(recovery.trim(), &saved.recovery_hash) {
        return Err(AppError::License("INVALID_RECOVERY"));
    }
    let new_hash = hash(new_pin)?;
    c.execute("UPDATE security_state SET pin_hash=?1,failed_attempts=0,lock_until=0,biometric_enabled=0 WHERE id=1",[new_hash])?;
    session.unlock();
    status(c, session, now)
}
pub fn change_pin(
    c: &Connection,
    session: &SecuritySession,
    old: &str,
    new: &str,
    now: i64,
) -> Result<SecurityStatus, AppError> {
    validate_pin(new)?;
    unlock_pin(c, session, old, now)?;
    c.execute(
        "UPDATE security_state SET pin_hash=?1 WHERE id=1",
        [hash(new)?],
    )?;
    status(c, session, now)
}
pub fn disable_pin(
    c: &Connection,
    session: &SecuritySession,
    pin: &str,
    now: i64,
) -> Result<SecurityStatus, AppError> {
    require_unlocked(c, session)?;
    unlock_pin(c, session, pin, now)?;
    c.execute("DELETE FROM security_state WHERE id=1", [])?;
    session.lock();
    status(c, session, now)
}
pub fn set_biometric(
    c: &Connection,
    session: &SecuritySession,
    pin: &str,
    enabled: bool,
    now: i64,
) -> Result<SecurityStatus, AppError> {
    unlock_pin(c, session, pin, now)?;
    c.execute(
        "UPDATE security_state SET biometric_enabled=?1 WHERE id=1",
        [i64::from(enabled)],
    )?;
    status(c, session, now)
}
pub fn biometric_allowed(c: &Connection) -> Result<bool, AppError> {
    Ok(record(c)?.is_some_and(|r| r.biometric))
}
pub fn biometric_success(
    c: &Connection,
    session: &SecuritySession,
    now: i64,
) -> Result<SecurityStatus, AppError> {
    if !biometric_allowed(c)? {
        return Err(AppError::License("BIOMETRIC_DISABLED"));
    }
    session.unlock();
    status(c, session, now)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{db, services::accounting_service};
    #[test]
    fn pin_is_optional_until_enabled_and_can_be_disabled_with_verification() {
        let c = db::in_memory().unwrap();
        let session = SecuritySession::default();
        let now = 1_800_000_000;
        assert!(!status(&c, &session, now).unwrap().configured);
        assert!(require_unlocked(&c, &session).is_ok());
        assert!(confirm_sensitive_pin(&c, &session, "", now).is_ok());
        let accounts_before = accounting_service::get_accounts(&c).unwrap().len();
        setup(&c, &session, "739152", now).unwrap();
        session.lock();
        assert_eq!(
            require_unlocked(&c, &session).unwrap_err().code(),
            "APP_LOCKED"
        );
        unlock_pin(&c, &session, "739152", now).unwrap();
        assert_eq!(
            disable_pin(&c, &session, "000000", now).unwrap_err().code(),
            "INVALID_PIN"
        );
        assert!(status(&c, &session, now).unwrap().configured);
        unlock_pin(&c, &session, "739152", now).unwrap();
        let disabled = disable_pin(&c, &session, "739152", now).unwrap();
        assert!(!disabled.configured);
        assert!(!disabled.biometric_enabled);
        assert!(require_unlocked(&c, &session).is_ok());
        assert!(confirm_sensitive_pin(&c, &session, "", now).is_ok());
        assert_eq!(
            accounting_service::get_accounts(&c).unwrap().len(),
            accounts_before
        );
    }
    #[test]
    fn setup_pin_recovery_and_cooldown_do_not_delete_financial_rows() {
        let c = db::in_memory().unwrap();
        let session = SecuritySession::default();
        let now = 1_800_000_000;
        let setup = setup(&c, &session, "123456", now).unwrap();
        assert_eq!(setup.recovery_code.len(), 24);
        assert!(require_unlocked(&c, &session).is_ok());
        session.lock();
        for _ in 0..5 {
            assert_eq!(
                unlock_pin(&c, &session, "000000", now).unwrap_err().code(),
                "INVALID_PIN"
            );
        }
        assert_eq!(
            unlock_pin(&c, &session, "123456", now).unwrap_err().code(),
            "PIN_RATE_LIMITED"
        );
        assert_eq!(
            unlock_pin(&c, &session, "123456", now + 61)
                .unwrap()
                .unlocked,
            true
        );
        session.lock();
        assert_eq!(
            reset_pin(&c, &session, "wrong", "654321", now + 62)
                .unwrap_err()
                .code(),
            "INVALID_RECOVERY"
        );
        assert_eq!(
            reset_pin(&c, &session, &setup.recovery_code, "654321", now + 62)
                .unwrap()
                .unlocked,
            true
        );
        session.lock();
        assert!(
            unlock_pin(&c, &session, "654321", now + 63)
                .unwrap()
                .unlocked
        );
        assert!(!accounting_service::get_accounts(&c).unwrap().is_empty());
        assert_eq!(status(&c, &session, now + 63).unwrap().configured, true);
        // Recovery code is hashed, not stored in SQLite plaintext.
        let hash: String = c
            .query_row("SELECT recovery_hash FROM security_state", [], |r| r.get(0))
            .unwrap();
        assert!(!hash.contains(&setup.recovery_code));
    }
}

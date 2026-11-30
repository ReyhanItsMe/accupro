use crate::{
    models::*,
    services::{
        license_service::{self, DeviceIdentity},
        security_service::{self as svc, SecuritySession},
    },
};
use rusqlite::Connection;
use std::sync::Mutex;
use tauri::{AppHandle, State};
fn active(c: &Connection, device: &DeviceIdentity) -> Result<(), String> {
    license_service::require_active(c, &device.0).map_err(|e| e.to_string())
}
fn now() -> i64 {
    chrono::Utc::now().timestamp()
}
#[tauri::command]
pub fn get_security_status(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
) -> Result<SecurityStatus, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    active(&c, &device)?;
    svc::status(&c, &session, now()).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn setup_pin(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: PinPayload,
) -> Result<RecoverySetup, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    active(&c, &device)?;
    svc::setup(&c, &session, &payload.pin, now()).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn unlock_pin(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: PinPayload,
) -> Result<SecurityStatus, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    active(&c, &device)?;
    svc::unlock_pin(&c, &session, &payload.pin, now()).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn reset_pin(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: PinRecoveryPayload,
) -> Result<SecurityStatus, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    active(&c, &device)?;
    svc::reset_pin(
        &c,
        &session,
        &payload.recovery_code,
        &payload.new_pin,
        now(),
    )
    .map_err(|e| e.to_string())
}
#[tauri::command]
pub fn change_pin(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: PinChangePayload,
) -> Result<SecurityStatus, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    active(&c, &device)?;
    svc::change_pin(&c, &session, &payload.old_pin, &payload.new_pin, now())
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub fn disable_pin(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: PinPayload,
) -> Result<SecurityStatus, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    active(&c, &device)?;
    svc::disable_pin(&c, &session, &payload.pin, now()).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn lock_app(
    db: State<'_, Mutex<Connection>>,
    session: State<'_, SecuritySession>,
) -> Result<SecurityStatus, String> {
    session.lock();
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    svc::status(&c, &session, now()).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn set_biometric_enabled(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: BiometricSettingPayload,
) -> Result<SecurityStatus, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    active(&c, &device)?;
    if payload.enabled {
        #[cfg(target_os = "android")]
        {
            use tauri_plugin_biometric::BiometricExt;
            let st = app.biometric().status().map_err(|e| e.to_string())?;
            if !st.is_available {
                return Err("Biometrik tidak tersedia pada perangkat ini.".into());
            }
        }
        #[cfg(not(target_os = "android"))]
        {
            let _ = &app;
            return Err("Biometrik hanya tersedia pada Android.".into());
        }
    }
    let _ = &app;
    svc::set_biometric(&c, &session, &payload.pin, payload.enabled, now())
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub fn unlock_biometric(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
) -> Result<SecurityStatus, String> {
    {
        let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
        active(&c, &device)?;
        if !svc::biometric_allowed(&c).map_err(|e| e.to_string())? {
            return Err("Biometrik belum diaktifkan.".into());
        }
    }
    #[cfg(target_os = "android")]
    {
        use tauri_plugin_biometric::{AuthOptions, BiometricExt};
        let options = AuthOptions {
            allow_device_credential: false,
            data_to_encrypt: None,
            data_to_decrypt: None,
            cancel_title: Some("Gunakan PIN".into()),
            fallback_title: None,
            title: Some("Buka AccuPro".into()),
            subtitle: Some("Verifikasi biometrik".into()),
            confirmation_required: Some(true),
        };
        app.biometric()
            .authenticate("Buka AccuPro".into(), options)
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = &app;
        return Err("Biometrik hanya tersedia pada Android.".into());
    }
    #[cfg(target_os = "android")]
    {
        let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
        active(&c, &device)?;
        svc::biometric_success(&c, &session, now()).map_err(|e| e.to_string())
    }
}

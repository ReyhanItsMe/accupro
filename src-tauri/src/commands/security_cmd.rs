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
pub fn set_external_picker_active(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    enabled: bool,
) -> Result<(), String> {
    if enabled {
        let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
        active(&c, &device)?;
        svc::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
        session.start_external_picker();
    } else {
        session.end_external_picker();
    }
    Ok(())
}
#[tauri::command]
pub fn set_biometric_enabled(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: BiometricSettingPayload,
) -> Result<SecurityStatus, String> {
    {
        let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
        active(&c, &device)?;
        // Verify the current PIN (including its cooldown) before opening Android's prompt.
        svc::unlock_pin(&c, &session, &payload.pin, now()).map_err(|e| e.to_string())?;
    }
    if payload.enabled {
        #[cfg(target_os = "android")]
        {
            use tauri_plugin_biometric::{AuthOptions, BiometricExt};
            let st = app.biometric().status().map_err(|e| e.to_string())?;
            if !st.is_available {
                return Err("Biometrik tidak tersedia pada perangkat ini.".into());
            }
            session
                .start_biometric_prompt()
                .map_err(|e| e.to_string())?;
            let options = AuthOptions {
                allow_device_credential: false,
                data_to_encrypt: None,
                data_to_decrypt: None,
                cancel_title: Some("Batal".into()),
                fallback_title: None,
                title: Some("Aktifkan biometrik AccuPro".into()),
                subtitle: Some("Verifikasi sidik jari atau wajah untuk melanjutkan".into()),
                confirmation_required: Some(true),
            };
            let authentication = app
                .biometric()
                .authenticate("Verifikasi biometrik".into(), options);
            if let Err(e) = authentication {
                session.end_biometric_prompt();
                return Err(format!(
                    "Verifikasi biometrik dibatalkan atau gagal: {e}. Biometrik tidak diaktifkan."
                ));
            }
            // Persist only after a successful OS authentication. Always release the
            // focus guard, even if the database/license changed during the prompt.
            let result = (|| {
                let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
                active(&c, &device)?;
                svc::set_biometric(&c, &session, &payload.pin, true, now())
                    .map_err(|e| e.to_string())
            })();
            session.end_biometric_prompt();
            return result;
        }
        #[cfg(not(target_os = "android"))]
        {
            let _ = &app;
            return Err("Biometrik hanya tersedia pada Android.".into());
        }
    }
    let _ = &app;
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    active(&c, &device)?;
    svc::set_biometric(&c, &session, &payload.pin, false, now()).map_err(|e| e.to_string())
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
        session
            .start_biometric_prompt()
            .map_err(|e| e.to_string())?;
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
        let authentication = app.biometric().authenticate("Buka AccuPro".into(), options);
        if let Err(e) = authentication {
            session.end_biometric_prompt();
            return Err(format!("Biometrik gagal: {e}. Gunakan PIN atau coba lagi."));
        }
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = &app;
        return Err("Biometrik hanya tersedia pada Android.".into());
    }
    #[cfg(target_os = "android")]
    {
        // Always clear the guard, including database/license failures after the prompt.
        let result = (|| {
            let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
            active(&c, &device)?;
            svc::biometric_success(&c, &session, now()).map_err(|e| e.to_string())
        })();
        session.end_biometric_prompt();
        result
    }
}

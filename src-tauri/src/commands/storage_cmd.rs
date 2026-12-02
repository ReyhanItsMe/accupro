use crate::{
    models::{PortableImportPayload, RestorePayload, SetSettingPayload, StorageInfo},
    services::{
        encrypted_backup::{self, DatabaseKey},
        license_service::{self, DeviceIdentity},
        portable_backup,
        security_service::{self, SecuritySession},
        storage_service as svc,
    },
};
use rusqlite::Connection;
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};
/// Use Tauri's per-app PRIVATE directory (Android: under /data/user/0/<package>/).
/// Never hardcode the package path: debug/release identifiers may differ.
fn storage(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let root = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let target = root.join("backups");
    std::fs::create_dir_all(&target).map_err(|e| e.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&target, std::fs::Permissions::from_mode(0o700))
            .map_err(|e| e.to_string())?;
    }
    // Never copy plaintext legacy .db backups into the v0.20 encrypted folder.
    // Originals remain untouched for an explicit, recoverable legacy import later.
    Ok(target)
}
#[tauri::command]
pub fn get_all_settings(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
) -> Result<std::collections::BTreeMap<String, String>, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
    svc::get_all_settings(&c).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn set_setting(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: SetSettingPayload,
) -> Result<(), String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
    svc::set_setting(&c, &payload.key, &payload.value).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn get_storage_info(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
) -> Result<StorageInfo, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
    let root = storage(&app)?;
    let mut info = svc::get_storage_info(&c, &root).map_err(|e| e.to_string())?;
    info.backups = encrypted_backup::list(&root).map_err(|e| e.to_string())?;
    Ok(info)
}
#[tauri::command]
pub fn backup_database(
    app: AppHandle,
    key: State<'_, DatabaseKey>,
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
) -> Result<String, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
    encrypted_backup::backup(&c, &storage(&app)?, &key.0).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn restore_database(
    app: AppHandle,
    key: State<'_, DatabaseKey>,
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: RestorePayload,
) -> Result<(), String> {
    let mut c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
    security_service::confirm_sensitive_pin(
        &c,
        &session,
        &payload.pin,
        chrono::Utc::now().timestamp(),
    )
    .map_err(|e| e.to_string())?;
    encrypted_backup::restore(&mut c, &storage(&app)?, &payload.backup_filename, &key.0)
        .map_err(|e| e.to_string())?;
    session.lock();
    Ok(())
}

/// Portable export: encrypted payload may be saved to a user-selected file; key shown once.
#[tauri::command]
pub fn export_portable_database(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
) -> Result<portable_backup::PortableExport, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
    portable_backup::export(&c).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn import_portable_database(
    app: AppHandle,
    key: State<'_, DatabaseKey>,
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: PortableImportPayload,
) -> Result<(), String> {
    let mut c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::confirm_sensitive_pin(
        &c,
        &session,
        &payload.pin,
        chrono::Utc::now().timestamp(),
    )
    .map_err(|e| e.to_string())?;
    portable_backup::import(
        &mut c,
        &storage(&app)?,
        &key.0,
        &payload.encrypted_data,
        &payload.recovery_code,
    )
    .map_err(|e| e.to_string())?;
    session.lock();
    Ok(())
}

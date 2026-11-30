use crate::{
    models::{RestorePayload, SetSettingPayload, StorageInfo},
    services::{
        license_service::{self, DeviceIdentity},
        storage_service as svc,
    },
};
use rusqlite::Connection;
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};
#[cfg(not(target_os = "android"))]
fn storage(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("custom"))
}

/// Android: request Context.getExternalFilesDir(null), not a hardcoded /storage path.
/// Adapter alone touches JNI; portable storage service only receives a Path.
#[cfg(target_os = "android")]
fn storage(_app: &AppHandle) -> Result<std::path::PathBuf, String> {
    use jni::{
        JavaVM,
        objects::{JObject, JString, JValue},
    };
    let context = ndk_context::android_context();
    let vm = unsafe { JavaVM::from_raw(context.vm().cast()) }.map_err(|e| e.to_string())?;
    let mut env = vm.attach_current_thread().map_err(|e| e.to_string())?;
    let app_context =
        std::mem::ManuallyDrop::new(unsafe { JObject::from_raw(context.context().cast()) });
    let dir = env
        .call_method(
            &*app_context,
            "getExternalFilesDir",
            "(Ljava/lang/String;)Ljava/io/File;",
            &[JValue::Object(&JObject::null())],
        )
        .and_then(|value| value.l())
        .map_err(|e| e.to_string())?;
    if dir.is_null() {
        return Err("Penyimpanan eksternal khusus aplikasi tidak tersedia.".into());
    }
    let value = env
        .call_method(dir, "getAbsolutePath", "()Ljava/lang/String;", &[])
        .and_then(|value| value.l())
        .map_err(|e| e.to_string())?;
    let path: String = env
        .get_string(&JString::from(value))
        .map_err(|e| e.to_string())?
        .into();
    // ManuallyDrop keeps ndk_context's global ref owned by the Android runtime.
    Ok(std::path::PathBuf::from(path).join("custom"))
}
#[tauri::command]
pub fn get_all_settings(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
) -> Result<std::collections::BTreeMap<String, String>, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    svc::get_all_settings(&c).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn set_setting(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    payload: SetSettingPayload,
) -> Result<(), String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    svc::set_setting(&c, &payload.key, &payload.value).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn get_storage_info(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
) -> Result<StorageInfo, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    svc::get_storage_info(&c, &storage(&app)?).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn backup_database(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
) -> Result<String, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    svc::backup_database(&c, &storage(&app)?).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn restore_database(
    app: AppHandle,
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    payload: RestorePayload,
) -> Result<(), String> {
    let mut c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    svc::restore_database(&mut c, &storage(&app)?, &payload.backup_filename)
        .map_err(|e| e.to_string())
}

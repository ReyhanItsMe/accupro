use crate::{
    models::{ActivateLicensePayload, DeviceIdResponse, LicenseStatus},
    services::license_service::{self as svc, DeviceIdentity},
};
use rusqlite::Connection;
use std::sync::Mutex;
use tauri::State;
#[tauri::command]
pub fn get_device_id(device: State<'_, DeviceIdentity>) -> DeviceIdResponse {
    DeviceIdResponse {
        device_id: device.0.clone(),
    }
}
#[tauri::command]
pub fn get_license_status(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
) -> Result<LicenseStatus, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    svc::get_status(&c, &device.0).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn activate_license(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    payload: ActivateLicensePayload,
) -> Result<LicenseStatus, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    svc::activate(&c, &device.0, &payload.license_token).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn clear_license(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
) -> Result<LicenseStatus, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    svc::clear(&c, &device.0).map_err(|e| e.to_string())
}

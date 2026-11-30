use crate::{
    models::{LocalSession, SaveSessionPayload},
    services::auth_service,
};
use rusqlite::Connection;
use std::sync::Mutex;
use tauri::State;
#[tauri::command]
pub fn save_local_session(
    db: State<'_, Mutex<Connection>>,
    payload: SaveSessionPayload,
) -> Result<LocalSession, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    auth_service::save_local_session(&c, payload).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn get_local_session(db: State<'_, Mutex<Connection>>) -> Result<Option<LocalSession>, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    auth_service::get_local_session(&c).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn clear_local_session(db: State<'_, Mutex<Connection>>) -> Result<(), String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    auth_service::clear_local_session(&c).map_err(|e| e.to_string())
}

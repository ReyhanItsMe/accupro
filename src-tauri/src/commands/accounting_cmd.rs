use crate::{
    models::*,
    services::{
        accounting_service as svc,
        license_service::{self, DeviceIdentity},
        security_service::{self, SecuritySession},
    },
};
use rusqlite::Connection;
use std::sync::Mutex;
use tauri::State;
#[tauri::command]
pub fn get_accounts(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
) -> Result<Vec<Account>, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
    svc::get_accounts(&c).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn create_account(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: CreateAccountPayload,
) -> Result<Account, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
    svc::create_account(&c, payload).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn create_journal(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: CreateJournalPayload,
) -> Result<Journal, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
    svc::create_journal(&c, payload).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn get_journals(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: Option<JournalFilter>,
) -> Result<Vec<Journal>, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
    svc::get_journals(&c, payload.unwrap_or_default()).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn get_ledger(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: LedgerFilter,
) -> Result<Vec<LedgerRow>, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
    svc::get_ledger(&c, payload).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn get_dashboard_summary(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: MonthFilter,
) -> Result<DashboardSummary, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
    svc::get_dashboard_summary(&c, payload).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn get_financial_report(
    db: State<'_, Mutex<Connection>>,
    device: State<'_, DeviceIdentity>,
    session: State<'_, SecuritySession>,
    payload: ReportFilter,
) -> Result<FinancialReport, String> {
    let c = db.lock().map_err(|_| "Database terkunci".to_string())?;
    license_service::require_active(&c, &device.0).map_err(|e| e.to_string())?;
    security_service::require_unlocked(&c, &session).map_err(|e| e.to_string())?;
    svc::get_financial_report(&c, payload).map_err(|e| e.to_string())
}

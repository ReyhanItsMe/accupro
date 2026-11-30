//! Shared accounting core. `cargo check/test --lib` works without Tauri/Android GUI.
#[cfg(feature = "native")]
pub mod commands;
pub mod db;
pub mod error;
pub mod models;
pub mod repositories;
pub mod services;
#[cfg(feature = "native")]
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    use std::{fs, sync::Mutex};
    use tauri::Manager;
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            fs::create_dir_all(&dir)?;
            let c = db::open_database(&dir.join("accupro.sqlite3"))?;
            let id = services::license_service::native_device_id(&dir)?;
            app.manage(services::license_service::DeviceIdentity(id));
            app.manage(Mutex::new(c));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::license_cmd::get_device_id,
            commands::license_cmd::get_license_status,
            commands::license_cmd::activate_license,
            commands::license_cmd::clear_license,
            commands::accounting_cmd::get_accounts,
            commands::accounting_cmd::create_account,
            commands::accounting_cmd::create_journal,
            commands::accounting_cmd::get_journals,
            commands::accounting_cmd::get_ledger,
            commands::accounting_cmd::get_dashboard_summary,
            commands::accounting_cmd::get_financial_report,
            commands::storage_cmd::get_all_settings,
            commands::storage_cmd::set_setting,
            commands::storage_cmd::get_storage_info,
            commands::storage_cmd::backup_database,
            commands::storage_cmd::restore_database
        ])
        .run(tauri::generate_context!())
        .expect("gagal menjalankan AccuPro");
}

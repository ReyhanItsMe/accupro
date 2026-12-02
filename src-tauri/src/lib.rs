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
        .plugin(tauri_plugin_android_fs::init())
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::Focused(false)) {
                if let Some(session) =
                    window.try_state::<services::security_service::SecuritySession>()
                {
                    if !session.system_activity_active() {
                        session.lock();
                    }
                }
            }
        })
        .setup(|app| {
            #[cfg(target_os = "android")]
            app.handle().plugin(tauri_plugin_biometric::init())?;
            let dir = app.path().app_data_dir()?;
            fs::create_dir_all(&dir)?;
            let key = db::key::device_key(&dir)?;
            let c = db::open_encrypted_database(&dir.join("accupro.sqlite3"), &key)?;
            app.manage(services::encrypted_backup::DatabaseKey(key));
            let id = services::license_service::native_device_id(&dir)?;
            app.manage(services::license_service::DeviceIdentity(id));
            app.manage(Mutex::new(c));
            app.manage(services::security_service::SecuritySession::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::license_cmd::get_device_id,
            commands::license_cmd::get_license_status,
            commands::license_cmd::activate_license,
            commands::license_cmd::clear_license,
            commands::security_cmd::get_security_status,
            commands::security_cmd::setup_pin,
            commands::security_cmd::unlock_pin,
            commands::security_cmd::reset_pin,
            commands::security_cmd::change_pin,
            commands::security_cmd::disable_pin,
            commands::security_cmd::lock_app,
            commands::security_cmd::set_external_picker_active,
            commands::security_cmd::set_biometric_enabled,
            commands::security_cmd::unlock_biometric,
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
            commands::storage_cmd::restore_database,
            commands::storage_cmd::export_portable_database,
            commands::storage_cmd::import_portable_database
        ])
        .run(tauri::generate_context!())
        .expect("gagal menjalankan AccuPro");
}

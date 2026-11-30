// Kerangka native: jangan mendaftarkan list_journals/list_accounts/create_journal sebelum
// backend persistent (mis. SQLite) benar-benar siap. Ketiganya tetap memakai fallback lokal JS.
#[tauri::command]
fn native_status() -> &'static str {
    "AccuPro native shell siap; data keuangan masih tersimpan secara lokal di WebView"
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .invoke_handler(tauri::generate_handler![native_status])
        .run(tauri::generate_context!())
        .expect("gagal menjalankan AccuPro");
}

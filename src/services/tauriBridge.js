/**
 * Pintu tunggal pemanggilan invoke() Rust + fallback browser.
 *
 * Aturan: SEMUA akses ke Tauri (perintah Rust, plugin, event) wajib lewat modul ini,
 * agar bagian UI tidak bergantung langsung pada @tauri-apps/* dan tetap bisa dites
 * di browser biasa dan pada tiga command jurnal yang belum punya backend native lewat `fallback`.
 */
import { invoke, isTauri } from '@tauri-apps/api/core'
import { onOpenUrl } from '@tauri-apps/plugin-deep-link'

export { isTauri }

// Shell 0.13 belum punya backend jurnal native. Bahkan saat berjalan di Android,
// tiga operasi ini harus tetap memakai fallback localStorage, bukan invoke Rust yang
// belum terdaftar. Hapus satu per satu hanya ketika command Rust + migrasi data siap.
const WEBVIEW_LOCAL_COMMANDS = new Set(['list_journals', 'list_accounts', 'create_journal'])

/**
 * Memanggil perintah Rust (`#[tauri::command]`).
 *
 * @param {string} command  nama perintah, mis. "list_journals"
 * @param {object} args     argumen untuk Rust
 * @param {(args: object) => any} [fallback]  browser atau command yang sementara berjalan di WebView
 */
export async function callCommand(command, args = {}, fallback) {
  if (isTauri() && !WEBVIEW_LOCAL_COMMANDS.has(command)) return invoke(command, args)
  if (typeof fallback === 'function') return fallback(args)
  throw new Error(
    `Perintah "${command}" hanya tersedia di aplikasi Tauri (backend Rust tidak berjalan di browser).`,
  )
}

/**
 * Listener deep link (mis. callback OAuth Google dari browser sistem).
 * @param {(url: string) => void} handler
 * @returns {Promise<() => void>} fungsi untuk berhenti mendengarkan.
 */
export async function listenDeepLink(handler) {
  if (!isTauri()) return () => {}
  return onOpenUrl((urls) => urls.forEach((url) => handler(url)))
}

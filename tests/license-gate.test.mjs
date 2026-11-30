import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')
test('rute akuntansi memerlukan PaidGate, tanpa dependensi auth online', () => {
  const app = read('src/App.jsx')
  const route = read('src/components/layout/ProtectedRoute.jsx')
  const pkg = JSON.parse(read('package.json'))
  assert.match(route, /active \? <Outlet \/> : <PaidGate \/>/)
  assert.match(app, /path="journal"/)
  assert.match(app, /path="reports"/)
  assert.match(app, /path="settings"/)
  assert.doesNotMatch(app, /login|callback|DeepLink/)
  assert.ok(!pkg.dependencies['@supabase/supabase-js'])
  assert.ok(!pkg.dependencies['@tauri-apps/plugin-deep-link'])
  assert.equal(existsSync(new URL('../src/services/authService.js', import.meta.url)), false)
  assert.match(read('src/pages/license/PaidGate.jsx'), /--app-safe-top/)
})
test('kedua transport menolak akuntansi sebelum verifikasi lisensi Rust', () => {
  const server = read('src-tauri/src/bin/dev_server.rs')
  const accounting = read('src-tauri/src/commands/accounting_cmd.rs')
  const storage = read('src-tauri/src/commands/storage_cmd.rs')
  assert.match(server, /convert\(license::require_active\(c, device\)\)\?/)
  assert.match(accounting, /license_service::require_active/)
  assert.match(storage, /license_service::require_active/)
  assert.match(read('src-tauri/src/services/license_service.rs'), /option_env!\("ACCU_PUBLIC_KEY_HEX"\)/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('startup permission gate sits between the security gate and the app shell', () => {
  const route = read('src/components/layout/ProtectedRoute.jsx')
  assert.match(route, /import StartupPermissionsGate from '\.\.\/\.\.\/pages\/license\/StartupPermissionsGate\.jsx'/)
  assert.match(route, /<StartupPermissionsGate><Outlet \/><\/StartupPermissionsGate> : <SecurityGate \/>/)
})

test('startup permissions run only on Android native and only once', () => {
  const service = read('src/services/startupPermissions.js')
  assert.match(service, /Capacitor\.isNativePlatform\(\) && Capacitor\.getPlatform\(\) === 'android'/)
  assert.match(service, /PERMISSIONS_INTRO_KEY = 'accupro\.permissions\.intro\.v1'/)
  const gate = read('src/pages/license/StartupPermissionsGate.jsx')
  assert.match(gate, /useState\(\(\) => isStartupPermissionPlatform\(\) && !isStartupPermissionsDone\(\)\)/)
  assert.match(gate, /if \(!active\) return children/)
})

test('notification permission is asked before exact alarm, and alarm settings open only when not granted', () => {
  const service = read('src/services/startupPermissions.js')
  const notif = service.indexOf('requestReminderPermissions()')
  const alarm = service.indexOf('requestExactAlarmPermission()')
  assert.ok(notif > 0 && alarm > notif, 'notifikasi harus diminta sebelum alarm')
  assert.match(service, /if \(alarmNow === 'granted'\)/)
})

test('storage permission is requested only on the prompt state, never for Android 13+ photo picking', () => {
  const service = read('src/services/startupPermissions.js')
  assert.match(service, /if \(\(await readStorage\(\)\) === 'prompt'\)/)
  assert.match(service, /Filesystem\.requestPermissions\(\)/)
  assert.match(read('src/pages/license/StartupPermissionsGate.jsx'), /Foto diambil lewat pemilih foto sistem/)
})

test('each permission step is isolated so one refusal does not cancel the others', () => {
  const service = read('src/services/startupPermissions.js')
  const blocks = service.match(/try \{ result\.[a-zA-Z]+ = await [^\n]+\} catch/g) ?? []
  assert.ok(blocks.length >= 2, 'notifikasi dan alarm masing-masing dibungkus try')
})

test('manifest declares the permissions the startup screen asks for', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml')
  assert.match(manifest, /android\.permission\.POST_NOTIFICATIONS/)
  assert.match(manifest, /android\.permission\.SCHEDULE_EXACT_ALARM/)
  assert.match(manifest, /READ_EXTERNAL_STORAGE" android:maxSdkVersion="32"/)
})

test('local notification helpers read permission state without opening system settings', () => {
  const service = read('src/services/localNotifications.js')
  assert.match(service, /export async function getNotificationPermissionState\(\)/)
  const body = service.slice(service.indexOf('export async function readExactAlarmState'), service.indexOf('export async function requestExactAlarmPermission'))
  assert.match(body, /checkExactNotificationSetting/)
  assert.doesNotMatch(body, /changeExactNotificationSetting/)
})

test('statistics hub exposes the sections the page renders', () => {
  const hub = read('src/services/statisticsHub.js')
  for (const key of ['finance', 'shop', 'stock', 'payroll', 'receivables', 'budget', 'activity', 'categories', 'system']) {
    assert.match(hub, new RegExp(`\\b${key}: \\[`))
  }
  const page = read('src/pages/statistics/StatisticsPage.jsx')
  assert.match(page, /dataTour="statistics-page"/)
  for (const id of ['stats-kasir', 'stats-stok', 'stats-sdm', 'stats-piutang', 'stats-anggaran', 'stats-riwayat', 'stats-kategori', 'stats-sistem']) {
    assert.match(read('src/pages/statistics/StatisticsSections.jsx') + page, new RegExp(`'${id}'|"${id}"|id="${id}"`))
  }
})

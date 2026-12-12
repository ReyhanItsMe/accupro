import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8')
const policy = read('android/app/src/main/java/com/accupro/app/ScreenshotPolicy.java')
const plugin = read('android/app/src/main/java/com/accupro/app/AccuProPlugin.kt')
const activity = read('android/app/src/main/java/com/accupro/app/MainActivity.java')

test('screenshot blocking is FLAG_SECURE, on by default, and stored in one preference', () => {
  assert.match(policy, /FLAG_SECURE/)
  assert.match(policy, /getBoolean\(KEY, true\)/)
  assert.match(policy, /PREFS = "accupro_security"/)
  assert.match(policy, /clearFlags\(WindowManager\.LayoutParams\.FLAG_SECURE\)/)
})

test('MainActivity applies the saved choice at startup instead of always blocking', () => {
  assert.match(activity, /ScreenshotPolicy\.apply\(this, ScreenshotPolicy\.isBlocked\(this\)\)/)
  assert.doesNotMatch(activity, /setFlags\(WindowManager/)
})

test('the native plugin exposes get and set, and changes the window on the UI thread', () => {
  assert.match(plugin, /@PluginMethod fun getScreenshotBlocked\(call: PluginCall\)/)
  assert.match(plugin, /@PluginMethod fun setScreenshotBlocked\(call: PluginCall\)/)
  assert.match(plugin, /host\.runOnUiThread \{ ScreenshotPolicy\.apply\(host, blocked\) \}/)
})

test('the web service only calls the plugin on Android', () => {
  const service = read('src/services/screenshotPolicy.js')
  assert.match(service, /Capacitor\.getPlatform\(\) === 'android'/)
  assert.match(service, /nativePlugin\.getScreenshotBlocked\(\)/)
  assert.match(service, /nativePlugin\.setScreenshotBlocked\(\{ blocked: Boolean\(blocked\) \}\)/)
})

test('Keamanan shows the switch only where it works, with a warning when screenshots are allowed', () => {
  const page = read('src/pages/settings/SecurityPage.jsx')
  assert.match(page, /\{screenshotAvailable && <section aria-labelledby="screenshot-title"/)
  assert.match(page, /<Switch label="Blokir screenshot" checked=\{screenshotBlocked\}/)
  assert.match(page, /Screenshot diizinkan\. Data di layar/)
})

test('README describes the new default and where to change it', () => {
  assert.match(read('README.md'), /FLAG_SECURE` aktif secara default[\s\S]*Blokir screenshot/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { redactForLog, formatLogArgs, installDebugLog } from '../src/services/debugLog.js'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const server = read('android/app/src/main/java/com/accupro/app/DebugLogServer.kt')
const plugin = read('android/app/src/main/java/com/accupro/app/AccuProPlugin.kt')
const gradle = read('android/app/build.gradle')

test('the debug server listens only on loopback and only when the app is debuggable', () => {
  assert.match(server, /InetAddress\.getLoopbackAddress\(\)/)
  assert.doesNotMatch(server, /anyLocalAddress|0\.0\.0\.0|InetAddress\.getByName/)
  assert.match(server, /if \(!debuggable \|\| running\) return/)
  assert.match(plugin, /ApplicationInfo\.FLAG_DEBUGGABLE/)
  assert.match(plugin, /DebugLogServer\.start\(context, /)
})

test('every session requires a random code shown in a notification, compared in constant time', () => {
  assert.match(server, /SecureRandom/)
  assert.match(server, /MessageDigest\.isEqual\(/)
  assert.match(server, /NotificationCompat\.Builder/)
  assert.match(server, /Kode salah/)
  // Kode tidak boleh ikut ke aliran log, karena baris itu dikirim ke setiap klien yang sudah masuk.
  assert.doesNotMatch(server, /log\("[A-Z]+", ".*\$code/)
})

test('the release build type stays non-debuggable; only the debugLog variant is debuggable', () => {
  const release = gradle.match(/\n        release \{[\s\S]*?\n        \}/)?.[0] ?? ''
  assert.ok(release.length > 0)
  assert.doesNotMatch(release, /debuggable/)
  const debugLog = gradle.match(/\n        debugLog \{[\s\S]*?\n        \}/)?.[0] ?? ''
  assert.match(debugLog, /initWith release/)
  assert.match(debugLog, /debuggable true/)
  assert.match(debugLog, /matchingFallbacks = \['release'\]/)
})

test('the plugin exposes status and log methods used by the web side', () => {
  assert.match(plugin, /@PluginMethod fun debugStatus\(/)
  assert.match(plugin, /@PluginMethod fun debugLog\(/)
  assert.match(read('src/main.jsx'), /void installDebugLog\(\)/)
})

test('CI builds the debug-log variant only on request, signs it with the release key, and skips the draft release', () => {
  const workflow = read('.github/workflows/build.yml')
  assert.match(workflow, /android_debug_log:/)
  assert.match(workflow, /gradle_task=assembleDebugLog/)
  assert.match(workflow, /variant=debugLog; apk_suffix=debug-log/)
  assert.ok(workflow.includes('APK_NAME="AccuPro-${APP_VERSION}-${apk_suffix}.apk"'))
  assert.match(workflow, /apksigner" sign --ks release\.keystore/)
  // Upload harus memakai nama dari langkah penandatanganan. Path tetap mengarah ke APK rilis akan gagal untuk debug-log.
  assert.match(workflow, /id: sign[\s\S]*?path: \$\{\{ steps\.sign\.outputs\.apk_name \}\}/)
  assert.match(workflow, /echo "apk_name=\$APK_NAME" >> "\$GITHUB_OUTPUT"/)
  assert.match(workflow, /draft-release:[\s\S]*inputs\.android_debug_log\)/)
})

test('secrets are redacted before a line leaves the app', () => {
  const out = redactForLog('auth Bearer ya29.abc-DEF_123 and {"accessToken":"secret-token","pin":"123456"} recovery_code=ABCD-1234')
  assert.doesNotMatch(out, /ya29|secret-token|123456|ABCD-1234/)
  assert.match(out, /Bearer \*\*\*/)
})

test('redaction does not hide ordinary text', () => {
  assert.equal(redactForLog('Unggah 3 file ke Drive'), 'Unggah 3 file ke Drive')
})

test('long lines are cut to a bounded size', () => {
  assert.ok(redactForLog('x'.repeat(5000)).length <= 2001)
})

test('errors are formatted with their stack, and objects as JSON', () => {
  const text = formatLogArgs(['gagal', new TypeError('boom'), { step: 2 }])
  assert.match(text, /^gagal TypeError: boom/)
  assert.match(text, /\{"step":2\}$/)
})

test('outside the Android debug build the web hook installs nothing', async () => {
  const before = console.log
  assert.equal(await installDebugLog({ target: {} }), false)
  assert.equal(console.log, before)
})

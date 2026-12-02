import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { callCommand, httpCommand } from '../src/services/tauriBridge.js'
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('Capacitor + Go preview configured without deleting Rust reference', () => {
  const pkg = JSON.parse(read('package.json'))
  const cap = JSON.parse(read('capacitor.config.json'))
  assert.equal(pkg.version, '0.22.0-dev.1')
  assert.equal(JSON.parse(read('package-lock.json')).version, pkg.version)
  assert.equal(cap.appId, 'com.prixmastudio.accupro')
  assert.equal(cap.webDir, 'dist')
  assert.ok(pkg.dependencies['@capacitor/core'])
  assert.ok(pkg.dependencies['@capacitor/android'])
  assert.ok(existsSync(new URL('../android/app/src/main/java/com/accupro/app/AccuProPlugin.kt', import.meta.url)))
  assert.ok(existsSync(new URL('../src-tauri/src/lib.rs', import.meta.url)))
  assert.match(read('backend-go/go.mod'), /modernc.org\/sqlite/)
  assert.match(read('backend-go/go.mod'), /golang.org\/x\/mobile v0\.0\.0-20250408133729-978277e7eaf7/)
  assert.match(read('backend-go/mobile/tools.go'), /import _ "golang.org\/x\/mobile\/bind"/)
  assert.doesNotMatch(read('backend-go/go.mod'), /mattn\/go-sqlite3/)
  assert.match(read('backend-go/internal/db/db.go'), /Serialize\(\)/)
  assert.match(read('backend-go/internal/db/db.go'), /Seal\(s.key\[:\], magic, b\)/)
  assert.match(read('backend-go/internal/db/db.go'), /existing %s needs encrypted portable export/)
  assert.match(read('android/app/src/main/AndroidManifest.xml'), /android:allowBackup="false"/)
  const apkWorkflow = read('.github/workflows/build-apk.yml')
  assert.match(apkWorkflow, /gomobile bind/)
  assert.match(apkWorkflow, /upload-artifact/)
  assert.match(apkWorkflow, /mkdir -p android\/app\/src\/main\/assets/)
  assert.match(apkWorkflow, /mkdir -p android\/app\/libs/)
  assert.match(apkWorkflow, /\[\[ -f android\/app\/build\.gradle && -f android\/gradlew \]\]/)
  assert.match(apkWorkflow, /rm -f --/)
  assert.match(apkWorkflow, /tests\/auth\.test\.mjs/)
  assert.match(apkWorkflow, /src\/services\/authService\.js/)
})

test('adapter HTTP forwards existing wrapped arguments and propagates error', async () => {
  assert.equal(await callCommand('list_journals', {}, () => 'demo lokal'), 'demo lokal')
  const journal = { id: 'JRN-DB-000001', lines: [] }
  let actualUrl, actualOptions
  const result = await httpCommand('create_journal', { payload: { input: journal } }, async (url, options) => {
    actualUrl = url; actualOptions = options
    return { ok: true, json: async () => journal }
  })
  assert.deepEqual(result, journal)
  assert.equal(actualUrl, 'http://127.0.0.1:8080/api/invoke')
  assert.equal(actualOptions.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(actualOptions.body), { cmd: 'create_journal', args: { payload: { input: journal } } })
  await assert.rejects(httpCommand('create_journal', {}, async () => ({ ok: false, json: async () => ({ error: 'Tidak seimbang' }) })), /Tidak seimbang/)
  await assert.rejects(httpCommand('get_accounts', {}, async () => { throw Error('ECONNREFUSED') }), /Backend Go.*ECONNREFUSED/)
})

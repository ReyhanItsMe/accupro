import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { callCommand, httpCommand } from '../src/services/tauriBridge.js'

const fromRoot = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const pkg = JSON.parse(fromRoot('package.json'))
const lock = JSON.parse(fromRoot('package-lock.json'))
const config = JSON.parse(fromRoot('src-tauri/tauri.conf.json'))
const capability = JSON.parse(fromRoot('src-tauri/capabilities/default.json'))

test('versi Tauri, paket, dan jalur Vite sinkron; ikon dan permission disiapkan', () => {
  assert.equal(pkg.version, '0.19.0-dev.3')
  assert.equal(lock.version, pkg.version)
  assert.equal(lock.packages[''].version, pkg.version)
  assert.equal(config.version, pkg.version)
  assert.match(fromRoot('src-tauri/Cargo.toml'), /^version = "0\.19\.0-dev\.3"$/m)
  assert.match(pkg.devDependencies['@tauri-apps/cli'], /^\^2\./)
  assert.equal(config.build.frontendDist, '../dist')
  assert.equal(config.build.devUrl, 'http://localhost:1420')
  assert.equal(config.build.beforeDevCommand, 'npm run dev:tauri')
  assert.equal(pkg.scripts.dev, 'vite --mode termux')
  assert.match(fromRoot('vite.config.js'), /mode === 'termux' \? 5173 : 1420/)
  assert.equal(config.plugins?.['deep-link'], undefined)
  assert.ok(!capability.permissions.includes('deep-link:default'))
  assert.ok(capability.permissions.includes('opener:default'))
  assert.ok(existsSync(new URL('../src-tauri/icons/icon.png', import.meta.url)))
  assert.ok(existsSync(new URL('../src-tauri/src/lib.rs', import.meta.url)))
})

test('adapter HTTP memetakan command dan error', async () => {
  assert.equal(await callCommand('list_journals', {}, () => 'demo lokal'), 'demo lokal')
  const journal = { id: 'JRN-DB-000001', lines: [] }
  let actualUrl, actualOptions
  const result = await httpCommand('create_journal', { input: journal }, async (url, options) => {
    actualUrl = url; actualOptions = options
    return { ok: true, json: async () => journal }
  })
  assert.deepEqual(result, journal)
  assert.equal(actualUrl, 'http://127.0.0.1:3030/api/create_journal')
  assert.equal(actualOptions.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(actualOptions.body), { input: journal })
  await assert.rejects(httpCommand('create_journal', {}, async () => ({ ok: false, json: async () => ({ error: 'Tidak seimbang' }) })), /Tidak seimbang/)
  await assert.rejects(httpCommand('list_journals', {}, async () => { throw Error('ECONNREFUSED') }), /Backend Termux.*ECONNREFUSED/)
})

test('core bisnis tidak mengimpor Tauri; fitur HTTP tidak ikut APK native', () => {
  const cargo = fromRoot('src-tauri/Cargo.toml')
  const core = ['src-tauri/src/db/mod.rs', 'src-tauri/src/db/schema.rs', 'src-tauri/src/repositories/mod.rs', 'src-tauri/src/repositories/journal_repo.rs', 'src-tauri/src/services/mod.rs', 'src-tauri/src/models/mod.rs']
  for (const path of core) assert.doesNotMatch(fromRoot(path), /\btauri::|\bAppHandle\b|\bState\b/, path)
  assert.match(cargo, /dev-server = \["dep:tiny_http"\]/)
  assert.match(cargo, /required-features = \["dev-server"\]/)
  assert.match(fromRoot('src-tauri/src/bin/dev_server.rs'), /const BIND:\s*&str\s*=\s*"127\.0\.0\.1:3030"/)
  assert.match(fromRoot('src/services/tauriBridge.js'), /import\.meta\.env\?\.DEV === true/)
})

test('CI upstream menjaga release signed, patch sistem bar dan resource tidak ikut arsip', () => {
  const workflow = fromRoot('.github/workflows/build-android.yml')
  const ignore = fromRoot('.gitignore')
  assert.match(workflow, /setup-android@v4/)
  assert.match(workflow, /platforms;android-36/)
  assert.match(workflow, /tauri android init --ci/)
  assert.match(workflow, /npm run android:prepare/)
  assert.match(workflow, /tauri android build --apk --target aarch64 --features native/)
  assert.match(workflow, /name: AccuPro-\$\{\{ steps\.version\.outputs\.val \}\}-signed/)
  assert.match(workflow, /path: AccuPro-\$\{\{ steps\.version\.outputs\.val \}\}-signed\.apk/)
  const signAndUpload = workflow.slice(workflow.indexOf('      - name: Sign APK'), workflow.indexOf('      - name: Create draft GitHub Release'))
  assert.doesNotMatch(signAndUpload, /if:.*-dev/)
  assert.match(signAndUpload, /APKSIGNER.*verify --verbose/)
  assert.match(workflow, /- name: Create draft GitHub Release\n        if: \$\{\{ !contains\(steps\.version\.outputs\.val, '-dev'\) \}\}/)
  assert.match(ignore, /src-tauri\/gen\//)
  assert.match(ignore, /\*\*\/target\//)
  assert.match(ignore, /node_modules/)
})

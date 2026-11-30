import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { callCommand } from '../src/services/tauriBridge.js'

const fromRoot = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const pkg = JSON.parse(fromRoot('package.json'))
const lock = JSON.parse(fromRoot('package-lock.json'))
const config = JSON.parse(fromRoot('src-tauri/tauri.conf.json'))
const capability = JSON.parse(fromRoot('src-tauri/capabilities/default.json'))

test('versi Tauri, paket, dan jalur Vite sinkron; ikon dan permission disiapkan', () => {
  assert.equal(pkg.version, '0.14.0')
  assert.equal(lock.version, pkg.version)
  assert.equal(lock.packages[''].version, pkg.version)
  assert.equal(config.version, pkg.version)
  assert.match(fromRoot('src-tauri/Cargo.toml'), /^version = "0\.14\.0"$/m)
  assert.match(pkg.devDependencies['@tauri-apps/cli'], /^\^2\./)
  assert.equal(config.build.frontendDist, '../dist')
  assert.equal(config.build.devUrl, 'http://localhost:1420')
  assert.deepEqual(config.plugins['deep-link'].mobile[0].scheme, ['accupro'])
  assert.ok(capability.permissions.includes('deep-link:default'))
  assert.ok(capability.permissions.includes('opener:default'))
  assert.ok(existsSync(new URL('../src-tauri/icons/icon.png', import.meta.url)))
  assert.ok(existsSync(new URL('../src-tauri/src/lib.rs', import.meta.url)))
})

test('jurnal tetap memakai fallback WebView bahkan saat shell Tauri aktif', async () => {
  const old = globalThis.isTauri
  try {
    globalThis.isTauri = true
    for (const command of ['list_journals', 'list_accounts', 'create_journal']) {
      assert.equal(await callCommand(command, {}, () => 'fallback lokal'), 'fallback lokal')
    }
  } finally {
    if (old === undefined) delete globalThis.isTauri
    else globalThis.isTauri = old
  }
})

test('CI upstream menjaga release signed, patch sistem bar dan resource tidak ikut arsip', () => {
  const workflow = fromRoot('.github/workflows/build-android.yml')
  const ignore = fromRoot('.gitignore')
  assert.match(workflow, /setup-android@v4/)
  assert.match(workflow, /platforms;android-36/)
  assert.match(workflow, /tauri android init --ci/)
  assert.match(workflow, /npm run android:prepare/)
  assert.match(workflow, /tauri android build --apk --target aarch64/)
  assert.match(workflow, /AccuPro-release-signed\.apk/)
  assert.match(ignore, /src-tauri\/gen\//)
  assert.match(ignore, /\*\*\/target\//)
  assert.match(ignore, /node_modules/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {
  APP_VERSION, classifyUpdate, compareVersions, detectPlatform, isDowngrade, parseSha256Digest,
  pickAsset, pickLatestRelease, readUpdatePrefs, shouldAutoCheck, verifyDownload, writeUpdatePrefs,
  rememberVersion, readHighestVersion, checkForUpdate, prepareUpdateInstall,
  downloadNativeUpdate, isTrustedUpdateUrl,
} from '../src/services/appUpdate.js'
import { WHATS_NEW, whatsNewFor } from '../src/config/whatsNew.js'
import { readIdleLockMinutes, writeIdleLockMinutes, isIdle, normalizeIdleMinutes } from '../src/services/idleLock.js'
import { lowStockProducts } from '../src/services/stockAlerts.js'

function memoryStorage() {
  const map = new Map()
  return { getItem: k => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) }
}

test('app version is 1.18.4, matches package.json, and what-is-new covers it', async () => {
  const { readFileSync } = await import('node:fs')
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(APP_VERSION, '1.18.4')
  assert.equal(pkg.version, APP_VERSION)
  assert.ok(whatsNewFor('1.18.4').length >= 3)
  assert.deepEqual(whatsNewFor('9.9.9'), [])
  assert.ok(Object.isFrozen(WHATS_NEW))
})

test('versions compare numerically and pre-releases sort below stable', () => {
  assert.equal(compareVersions('1.10.0', '1.9.9'), 1)
  assert.equal(compareVersions('v1.5.2', '1.5.2'), 0)
  assert.equal(compareVersions('2.0.0-beta.1', '2.0.0'), -1)
  assert.throws(() => compareVersions('abc', '1.0.0'))
})

test('update category follows the version digit that changed', () => {
  assert.equal(classifyUpdate('1.5.2', '1.5.3'), 'patch')
  assert.equal(classifyUpdate('1.5.2', '1.6.0'), 'minor')
  assert.equal(classifyUpdate('1.5.2', '2.0.0'), 'major')
  assert.equal(classifyUpdate('1.5.2', '1.5.2'), 'none')
  assert.equal(classifyUpdate('1.5.2', '1.5.0'), 'none')
  assert.equal(classifyUpdate('1.2.1', '1.6.0'), 'minor')
})

test('stable channel ignores drafts and pre-releases; beta may use pre-releases', () => {
  const releases = [
    { tag_name: 'v1.7.0', draft: true, prerelease: false },
    { tag_name: 'v1.6.1-beta.1', draft: false, prerelease: true },
    { tag_name: 'v1.6.0', draft: false, prerelease: false },
    { tag_name: 'v1.5.2', draft: false, prerelease: false },
  ]
  assert.equal(pickLatestRelease(releases, 'stable').tag_name, 'v1.6.0')
  assert.equal(pickLatestRelease(releases, 'beta').tag_name, 'v1.6.1-beta.1')
  assert.equal(pickLatestRelease([], 'stable'), null)
})

test('checkForUpdate reports severity from the latest published release', async () => {
  const fakeFetch = async () => ({
    ok: true,
    json: async () => [
      { tag_name: 'v2.0.0', draft: true, assets: [] },
      { tag_name: 'v1.6.0', html_url: 'https://example.test/r', body: 'x', draft: false, prerelease: false,
        assets: [{ name: 'AccuPro-1.6.0-android.apk', browser_download_url: 'https://example.test/a.apk', size: 10, digest: null }] },
    ],
  })
  const result = await checkForUpdate({ channel: 'stable', current: '1.5.2', fetchImpl: fakeFetch })
  assert.equal(result.latest, '1.6.0')
  assert.equal(result.severity, 'minor')
  assert.equal(result.release.assets.length, 1)
})

test('checkForUpdate surfaces HTTP errors instead of guessing', async () => {
  await assert.rejects(checkForUpdate({ fetchImpl: async () => ({ ok: false, status: 403 }) }), /kode 403/)
})

test('platform detection and asset choice pick the right installer', () => {
  assert.equal(detectPlatform('Mozilla/5.0 (Linux; Android 14)'), 'android')
  assert.equal(detectPlatform('Mozilla/5.0 (X11; Linux x86_64)'), 'linux')
  assert.equal(detectPlatform('Mozilla/5.0 (Windows NT 10.0)'), 'windows')
  assert.equal(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)'), 'macos')
  assert.equal(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'), 'ios')
  const assets = [{ name: 'AccuPro-1.6.0-linux-x64.deb' }, { name: 'AccuPro-1.6.0-linux-x64.AppImage' }, { name: 'AccuPro-1.6.0-windows-x64-setup.exe' }]
  assert.equal(pickAsset(assets, 'linux').name, 'AccuPro-1.6.0-linux-x64.AppImage')
  assert.equal(pickAsset(assets, 'windows').name, 'AccuPro-1.6.0-windows-x64-setup.exe')
  assert.equal(pickAsset(assets, 'ios'), null)
})

test('verification accepts only a matching sha256 digest', async () => {
  const buffer = new TextEncoder().encode('isi file').buffer
  const digest = 'sha256:' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))].map(b => b.toString(16).padStart(2, '0')).join('')
  assert.equal(parseSha256Digest(digest).length, 64)
  assert.equal(await verifyDownload(buffer, digest), true)
  await assert.rejects(verifyDownload(new TextEncoder().encode('lain').buffer, digest), /tidak cocok/)
  await assert.rejects(verifyDownload(buffer, null), /tidak tersedia/)
  await assert.rejects(verifyDownload(buffer, 'md5:abc'), /tidak tersedia/)
})

test('prepareUpdateInstall refuses to download when there is no automatic backup', async () => {
  // Di lingkungan tes tidak ada backend, jadi cadangan harus gagal sebelum unduhan dimulai.
  let fetched = false
  await assert.rejects(prepareUpdateInstall({ release: { assets: [{ name: 'a.apk', url: 'x', digest: null }] } }, {
    platform: 'android',
    fetchImpl: async () => { fetched = true; return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) } },
  }), /Cadangan otomatis/)
  assert.equal(fetched, false)
})

test('Android update download goes through the native plugin and only trusts GitHub URLs', async () => {
  const calls = []
  const plugin = { downloadUpdate: async args => { calls.push(args); return { name: args.name } } }
  const asset = {
    name: 'AccuPro-1.17.13-go-capacitor.apk',
    url: 'https://github.com/ReyhanItsMe/accupro/releases/download/v1.17.13/AccuPro-1.17.13-go-capacitor.apk',
    digest: `sha256:${'a'.repeat(64)}`,
  }
  assert.equal(await downloadNativeUpdate(asset, plugin), asset.name)
  assert.deepEqual(calls, [{ url: asset.url, name: asset.name, sha256: 'a'.repeat(64) }])

  await assert.rejects(downloadNativeUpdate({ ...asset, url: 'https://evil.example/a.apk' }, plugin), /tidak dikenali/)
  await assert.rejects(downloadNativeUpdate({ ...asset, digest: null }, plugin), /Sidik file/)
  assert.equal(calls.length, 1)
  assert.equal(isTrustedUpdateUrl('http://github.com/a.apk'), false)
  assert.equal(isTrustedUpdateUrl('https://objects.githubusercontent.com/x'), true)
  assert.equal(isTrustedUpdateUrl('not a url'), false)
})

test('update preferences default safely and persist the channel', () => {
  const storage = memoryStorage()
  assert.deepEqual(readUpdatePrefs(storage), { channel: 'stable', lastCheckAt: 0, lastNotifiedVersion: '', pendingMajor: '' })
  writeUpdatePrefs({ channel: 'beta', pendingMajor: '2.0.0' }, storage)
  assert.equal(readUpdatePrefs(storage).channel, 'beta')
  assert.equal(readUpdatePrefs(storage).pendingMajor, '2.0.0')
  storage.setItem('accupro.update.prefs.v1', '{rusak')
  assert.equal(readUpdatePrefs(storage).channel, 'stable')
})

test('auto check runs at most once a day and recovers from clock changes', () => {
  const day = 24 * 60 * 60 * 1000
  assert.equal(shouldAutoCheck(0, 1000), true)
  assert.equal(shouldAutoCheck(1000, 1000 + day - 1), false)
  assert.equal(shouldAutoCheck(1000, 1000 + day), true)
  assert.equal(shouldAutoCheck(5000, 1000), true)
})

test('downgrade is detected from the highest version this device has run', () => {
  const storage = memoryStorage()
  rememberVersion('1.6.0', storage)
  rememberVersion('1.5.2', storage)
  assert.equal(readHighestVersion(storage), '1.6.0')
  assert.equal(isDowngrade('1.5.2', readHighestVersion(storage)), true)
  assert.equal(isDowngrade('1.6.0', readHighestVersion(storage)), false)
  assert.equal(isDowngrade('1.6.0', ''), false)
})

test('idle lock options normalize and inactivity is measured in minutes', () => {
  const storage = memoryStorage()
  assert.equal(readIdleLockMinutes(storage), 5)
  assert.equal(writeIdleLockMinutes('15', storage), 15)
  assert.equal(writeIdleLockMinutes('7', storage), 5)
  assert.equal(normalizeIdleMinutes(0), 0)
  assert.equal(isIdle(0, 4 * 60_000, 5), false)
  assert.equal(isIdle(0, 5 * 60_000, 5), true)
  assert.equal(isIdle(0, 99 * 60_000, 0), false)
})

test('low stock lists only tracked, non-trashed products at or below the threshold', () => {
  const products = [
    { name: 'A', tracks_stock: true, stock: 2, stock_in_trash: false },
    { name: 'B', tracks_stock: true, stock: 9, stock_in_trash: false },
    { name: 'C', tracks_stock: false, stock: 0, stock_in_trash: false },
    { name: 'D', tracks_stock: true, stock: 0, stock_in_trash: true },
    { name: 'E', tracks_stock: true, stock: 5, stock_in_trash: false },
  ]
  assert.deepEqual(lowStockProducts(products, 5).map(p => p.name), ['A', 'E'])
  assert.deepEqual(lowStockProducts(null, 5), [])
})

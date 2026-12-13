/**
 * Cek pembaruan AccuPro.
 * - Versi dibandingkan dengan rilis di GitHub (bukan draft).
 * - Kategori: patch (x.x.A), minor (x.A.x), major (A.x.x).
 * - Cadangan dibuat oleh versi yang sedang terpasang, tepat sebelum file pembaruan diunduh.
 */
import { APP_VERSION as CURRENT_VERSION } from '../config/appVersion.js'
import { callBackend, isRealBackend } from './tauriBridge.js'
import { isNative, nativePlugin } from './capacitorBridge.js'

export const APP_VERSION = CURRENT_VERSION
export const UPDATE_REPO = 'ReyhanItsMe/accupro'
export const RELEASE_PAGE = `https://github.com/${UPDATE_REPO}/releases`
const RELEASES_API = `https://api.github.com/repos/${UPDATE_REPO}/releases?per_page=20`
export const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000
const PREFS_KEY = 'accupro.update.prefs.v1'
const HIGHEST_KEY = 'accupro.update.highest-version.v1'
const LAST_RUN_KEY = 'accupro.update.last-run-version.v1'
export const PLATFORM_EXTENSIONS = Object.freeze({ android: '.apk', windows: '.exe', linux: '.appimage' })

export function parseVersion(value) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(value ?? '').trim())
  if (!match) return null
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), pre: match[4] ?? '' }
}

/** Mengembalikan -1, 0, atau 1. Versi pre-release dianggap lebih rendah dari versi resminya. */
export function compareVersions(a, b) {
  const left = typeof a === 'string' ? parseVersion(a) : a
  const right = typeof b === 'string' ? parseVersion(b) : b
  if (!left || !right) throw new Error('Format versi tidak dikenali.')
  for (const key of ['major', 'minor', 'patch']) {
    if (left[key] !== right[key]) return left[key] < right[key] ? -1 : 1
  }
  if (left.pre && !right.pre) return -1
  if (!left.pre && right.pre) return 1
  if (left.pre === right.pre) return 0
  return left.pre < right.pre ? -1 : 1
}

/** Kategori pembaruan dari selisih versi. Tanpa versi yang lebih baru, hasilnya 'none'. */
export function classifyUpdate(current, latest) {
  const now = parseVersion(current)
  const next = parseVersion(latest)
  if (!now || !next || compareVersions(next, now) <= 0) return 'none'
  if (next.major !== now.major) return 'major'
  if (next.minor !== now.minor) return 'minor'
  return 'patch'
}

export function normalizeChannel(value) {
  return value === 'beta' ? 'beta' : 'stable'
}

/** Stabil hanya memakai rilis resmi. Beta boleh memakai pre-release. Draft tidak pernah dipakai. */
export function pickLatestRelease(releases, channel = 'stable') {
  const allowPre = normalizeChannel(channel) === 'beta'
  const candidates = (Array.isArray(releases) ? releases : [])
    .filter(release => release && !release.draft && (allowPre || !release.prerelease))
    .filter(release => parseVersion(release.tag_name))
  candidates.sort((x, y) => compareVersions(y.tag_name, x.tag_name))
  return candidates[0] ?? null
}

export async function checkForUpdate({ channel = 'stable', current = APP_VERSION, fetchImpl = fetch } = {}) {
  const response = await fetchImpl(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' } })
  if (!response.ok) throw new Error(`Pemeriksaan pembaruan gagal (kode ${response.status}). Coba lagi nanti.`)
  const release = pickLatestRelease(await response.json(), channel)
  const latest = release ? release.tag_name.replace(/^v/, '') : current
  return {
    current,
    latest,
    severity: classifyUpdate(current, latest),
    release: release
      ? {
          tag: release.tag_name,
          url: release.html_url ?? RELEASE_PAGE,
          body: release.body ?? '',
          assets: (release.assets ?? []).map(asset => ({
            name: asset.name,
            url: asset.browser_download_url,
            size: asset.size,
            digest: asset.digest ?? null,
          })),
        }
      : null,
    checkedAt: Date.now(),
  }
}

export function detectPlatform(userAgent = globalThis.navigator?.userAgent ?? '') {
  const agent = userAgent.toLowerCase()
  if (/iphone|ipad|ipod/.test(agent)) return 'ios'
  if (/android/.test(agent)) return 'android'
  if (/windows/.test(agent)) return 'windows'
  if (/mac os x|macintosh/.test(agent)) return 'macos'
  if (/linux|x11/.test(agent)) return 'linux'
  return 'unknown'
}

export function pickAsset(assets = [], platform) {
  const extension = PLATFORM_EXTENSIONS[platform]
  if (!extension) return null
  return (assets ?? []).find(asset => String(asset.name).toLowerCase().endsWith(extension)) ?? null
}

export function parseSha256Digest(digest) {
  const match = /^sha256:([a-f0-9]{64})$/i.exec(String(digest ?? ''))
  return match ? match[1].toLowerCase() : null
}

export async function sha256Hex(buffer) {
  const hash = await crypto.subtle.digest('SHA-256', buffer)
  return [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

/** File dipasang hanya jika sidiknya cocok dengan sidik resmi dari GitHub. */
export async function verifyDownload(buffer, digest) {
  const expected = parseSha256Digest(digest)
  if (!expected) throw new Error('Sidik file tidak tersedia di rilis ini, jadi file tidak bisa diverifikasi. Unduh manual dari halaman rilis.')
  const actual = await sha256Hex(buffer)
  if (actual !== expected) throw new Error('Sidik file tidak cocok. File mungkin rusak atau berubah, jadi tidak akan dipasang.')
  return true
}

export function readUpdatePrefs(storage = globalThis.localStorage) {
  const fallback = { channel: 'stable', lastCheckAt: 0, lastNotifiedVersion: '', pendingMajor: '' }
  try {
    const value = JSON.parse(storage.getItem(PREFS_KEY) ?? '{}')
    return {
      channel: normalizeChannel(value.channel),
      lastCheckAt: Number(value.lastCheckAt) || 0,
      lastNotifiedVersion: String(value.lastNotifiedVersion ?? ''),
      pendingMajor: parseVersion(value.pendingMajor) ? String(value.pendingMajor) : '',
    }
  } catch {
    return fallback
  }
}

export function writeUpdatePrefs(patch, storage = globalThis.localStorage) {
  const next = { ...readUpdatePrefs(storage), ...patch }
  storage.setItem(PREFS_KEY, JSON.stringify(next))
  return next
}

export function shouldAutoCheck(lastCheckAt, now = Date.now()) {
  return !lastCheckAt || now < lastCheckAt || now - lastCheckAt >= CHECK_INTERVAL_MS
}

/** Versi tertinggi yang pernah dibuka di perangkat ini. Dipakai untuk peringatan versi lama. */
export function readHighestVersion(storage = globalThis.localStorage) {
  const value = storage.getItem(HIGHEST_KEY)
  return parseVersion(value) ? value : ''
}

export function rememberVersion(version, storage = globalThis.localStorage) {
  const highest = readHighestVersion(storage)
  if (!highest || compareVersions(version, highest) > 0) storage.setItem(HIGHEST_KEY, version)
}

export function isDowngrade(current, highest) {
  return Boolean(highest) && compareVersions(current, highest) < 0
}

export function readLastRunVersion(storage = globalThis.localStorage) {
  return storage.getItem(LAST_RUN_KEY) ?? ''
}

export function writeLastRunVersion(version, storage = globalThis.localStorage) {
  storage.setItem(LAST_RUN_KEY, version)
}

/**
 * Cadangan sebelum pembaruan. Di aplikasi desktop dan Android dibuat oleh backend.
 * Di browser biasa cadangan memakai kode pemulihan, sehingga tidak dibuat otomatis.
 */
export async function backupBeforeUpdate() {
  if (!isRealBackend()) {
    throw new Error('Cadangan otomatis hanya tersedia di aplikasi desktop dan Android. Buat cadangan dari menu Penyimpanan dulu.')
  }
  await callBackend('backup_database')
  return true
}

const TRUSTED_UPDATE_HOSTS = new Set(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'])

/** Unduhan hanya boleh dari GitHub. Berlaku untuk jalur native dan browser. */
export function isTrustedUpdateUrl(url) {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && TRUSTED_UPDATE_HOSTS.has(parsed.hostname)
  } catch {
    return false
  }
}

/**
 * Android: unduhan dan verifikasi sidik dilakukan di sisi native.
 * WebView memblokir fetch ke CDN GitHub karena CORS, sehingga jalur fetch tidak bisa dipakai di HP.
 */
export async function downloadNativeUpdate(asset, plugin = nativePlugin) {
  const sha256 = parseSha256Digest(asset.digest)
  if (!sha256) throw new Error('Sidik file tidak tersedia di rilis ini, jadi file tidak bisa diverifikasi. Unduh manual dari halaman rilis.')
  if (!isTrustedUpdateUrl(asset.url)) throw new Error('Sumber pembaruan tidak dikenali.')
  const result = await plugin.downloadUpdate({ url: asset.url, name: asset.name, sha256 })
  return result?.name ?? asset.name
}

export async function downloadVerifiedAsset(asset, fetchImpl = fetch) {
  const response = await fetchImpl(asset.url)
  if (!response.ok) throw new Error('File pembaruan tidak bisa diunduh dari aplikasi ini. Unduh manual dari halaman rilis.')
  const buffer = await response.arrayBuffer()
  await verifyDownload(buffer, asset.digest)
  return { buffer, name: asset.name }
}

export function saveDownloadedFile({ buffer, name }) {
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/octet-stream' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Urutan wajib: cadangan dulu, lalu unduh, verifikasi sidik, baru simpan file. */
export async function prepareUpdateInstall(result, { platform = detectPlatform(), fetchImpl = fetch, native = isNative(), plugin = nativePlugin } = {}) {
  await backupBeforeUpdate()
  const asset = pickAsset(result?.release?.assets, platform)
  if (!asset) throw new Error('Belum ada file pembaruan untuk perangkat ini. Platform ini mungkin belum didukung.')
  if (native) return downloadNativeUpdate(asset, plugin)
  const file = await downloadVerifiedAsset(asset, fetchImpl)
  saveDownloadedFile(file)
  return file.name
}

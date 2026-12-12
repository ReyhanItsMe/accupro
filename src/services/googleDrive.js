/**
 * Cadangan ke Google Drive (Android). File disimpan di "appDataFolder": folder tersembunyi milik AccuPro
 * yang hanya bisa diakses aplikasi ini, dengan izin drive.appdata (tidak membaca berkas lain di Drive).
 *
 * File yang diunggah adalah cadangan .apbak yang sudah terenkripsi dengan kode pemulihan.
 * Google tidak memegang kode itu, jadi tanpa kode file tidak bisa dibuka.
 *
 * Butuh build dengan VITE_GOOGLE_WEB_CLIENT_ID (Web client ID dari Google Cloud Console).
 */
import { Capacitor } from '@capacitor/core'
import { requestWebToken, revokeWebToken } from './googleDriveWeb.js'

export const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
export const DRIVE_FILE_PREFIX = 'accupro-backup-'
export const SIGN_IN_TIMEOUT_MS = 120_000
/** Batas untuk memuat plugin dan initialize. Sebelumnya tidak dibatasi, sehingga tombol bisa "Memproses…" selamanya. */
export const SETUP_TIMEOUT_MS = 20_000
export const SETUP_TIMEOUT_MESSAGE = 'Layanan Google tidak merespons. Tutup aplikasi, buka lagi, lalu coba lagi.'
const API_ROOT = 'https://www.googleapis.com'
const TOKEN_MARGIN_MS = 5 * 60_000
export const ACCOUNT_KEY = 'accupro.google-drive.account.v1'

export function googleDriveConfigured() {
  return Boolean(import.meta.env?.VITE_GOOGLE_WEB_CLIENT_ID)
}

/** Login di browser hanya untuk mode pengembangan (npm run dev), supaya build web lain tidak membuka jalur ini. */
export function googleDriveWebSupported() {
  return Boolean(import.meta.env?.DEV) && !Capacitor.isNativePlatform() && googleDriveConfigured()
}

export function googleDriveAvailable() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' && googleDriveConfigured()
}

/** Nama file yang mudah dikenali di daftar Drive, diurutkan kronologis. */
export function driveFileName(now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
  return `${DRIVE_FILE_PREFIX}${stamp}.apbak`
}

/** Badan multipart/related untuk unggah: metadata JSON lalu isi file biner. */
export function buildMultipartBody(metadata, bytes, boundary) {
  const encoder = new TextEncoder()
  const head = encoder.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`)
  const tail = encoder.encode(`\r\n--${boundary}--`)
  const body = new Uint8Array(head.length + bytes.length + tail.length)
  body.set(head, 0)
  body.set(bytes, head.length)
  body.set(tail, head.length + bytes.length)
  return body
}

export class SessionExpiredError extends Error {
  constructor() {
    super('Sesi Google Drive berakhir. Ketuk lagi untuk masuk ulang.')
    this.name = 'SessionExpiredError'
  }
}

/**
 * Klien Drive dengan dependensi yang bisa diganti (untuk tes).
 * getToken() harus mengembalikan access token yang masih berlaku.
 */
export function createDriveClient({ fetchImpl = (...args) => globalThis.fetch(...args), getToken, randomId = () => globalThis.crypto.randomUUID().replace(/-/g, '') }) {
  async function request(path, { method = 'GET', headers = {}, body } = {}) {
    const token = await getToken()
    const response = await fetchImpl(`${API_ROOT}${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...headers }, body })
    if (response.status === 401) throw new SessionExpiredError()
    if (response.status === 403) throw new Error('Izin Google Drive belum lengkap. Ketuk "Putuskan", lalu hubungkan lagi dan setujui akses Drive.')
    if (!response.ok) throw new Error(`Google Drive menolak permintaan (${response.status}).`)
    return response
  }
  return {
    async upload(bytes, filename) {
      const boundary = `accupro${randomId()}`
      const body = buildMultipartBody({ name: filename, parents: ['appDataFolder'], mimeType: 'application/octet-stream' }, bytes, boundary)
      const response = await request('/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime', {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      })
      return response.json()
    },
    async list() {
      const params = new URLSearchParams({
        spaces: 'appDataFolder',
        fields: 'files(id,name,size,createdTime)',
        orderBy: 'createdTime desc',
        pageSize: '50',
        q: `name contains '${DRIVE_FILE_PREFIX}'`,
      })
      const data = await (await request(`/drive/v3/files?${params}`)).json()
      return Array.isArray(data.files) ? data.files : []
    },
    async download(id) {
      const response = await request(`/drive/v3/files/${encodeURIComponent(id)}?alt=media`)
      return new Uint8Array(await response.arrayBuffer())
    },
    async remove(id) {
      await request(`/drive/v3/files/${encodeURIComponent(id)}`, { method: 'DELETE' })
    },
  }
}

/* ----------------------- Sesi di aplikasi Android ----------------------- */

let cached = null

async function loadAuth() {
  const { GoogleAuth } = await import('@southdevs/capacitor-google-auth')
  return GoogleAuth
}

function withTimeout(promise, ms, message) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(message)
      error.name = 'TimeoutError'
      reject(error)
    }, ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

/** Pesan yang ramah untuk pengguna dari error plugin native. */
export function friendlySignInError(error) {
  const text = String(error?.message ?? error ?? '')
  if (/cancel/i.test(text) || /12501/.test(text)) return 'Login Google dibatalkan.'
  if (/initialize|not ready/i.test(text)) return 'Layanan Google belum siap. Tutup aplikasi lalu buka lagi, kemudian coba lagi.'
  return 'Login Google gagal. Periksa ID klien Web dan SHA-1 Android di Google Cloud, lalu coba lagi.'
}

/**
 * Masuk Google dan meminta izin Drive appdata. Dipanggil dari ketukan pengguna.
 * Urutan wajib: initialize (membawa clientId dan scope) lalu signIn. Plugin Android menolak signIn tanpa initialize.
 */
export async function connectGoogleDrive({
  onStatus,
  plugin,
  webToken,
  clientId = import.meta.env?.VITE_GOOGLE_WEB_CLIENT_ID,
  timeoutMs = SIGN_IN_TIMEOUT_MS,
} = {}) {
  if (!clientId) throw new Error('Google Drive belum dikonfigurasi di build ini.')
  const useNative = Boolean(plugin) || (!webToken && Capacitor.isNativePlatform())
  if (!useNative) {
    // Jalur browser hanya untuk mode pengembangan. Build produksi dan Electron tidak membuka login web.
    if (!webToken && !googleDriveWebSupported()) throw new Error('Google Drive di browser hanya tersedia di mode pengembangan. Gunakan aplikasi Android.')
    // Jalur browser (mode pengembangan): token dari Google Identity Services.
    const token = await withTimeout((webToken ?? requestWebToken)({ clientId, scope: DRIVE_APPDATA_SCOPE, onStatus }), timeoutMs, 'Login Google terlalu lama. Coba lagi.')
    cached = { accessToken: token.accessToken, expiresAt: Date.now() + token.expiresIn * 1000 }
    try { globalThis.localStorage?.setItem(ACCOUNT_KEY, JSON.stringify({ email: '', via: 'web' })) } catch { /* Tidak wajib. */ }
    return { email: '' }
  }
  // Status pertama harus muncul sebelum pekerjaan apa pun, supaya macet di tahap awal tetap terlihat di layar.
  onStatus?.('Menyiapkan login Google…')
  try {
    const setupMs = Math.min(timeoutMs, SETUP_TIMEOUT_MS)
    const GoogleAuth = plugin ?? await withTimeout(loadAuth(), setupMs, SETUP_TIMEOUT_MESSAGE)
    // Plugin Android membaca scopes sebagai string, bukan array. Array akan diabaikan diam-diam.
    await withTimeout(GoogleAuth.initialize({ clientId, scopes: DRIVE_APPDATA_SCOPE, grantOfflineAccess: false }), setupMs, SETUP_TIMEOUT_MESSAGE)
    onStatus?.('Membuka pilihan akun Google…')
    const user = await withTimeout(GoogleAuth.signIn({}), timeoutMs, 'Login Google terlalu lama. Coba lagi.')
    const accessToken = user?.authentication?.accessToken
    if (!accessToken) throw new Error('Google belum memberi izin akses Google Drive.')
    cached = { accessToken, expiresAt: Date.now() + 55 * 60_000 }
    const email = user?.email ?? ''
    try { globalThis.localStorage?.setItem(ACCOUNT_KEY, JSON.stringify({ email })) } catch { /* Tidak wajib. */ }
    return { email }
  } catch (error) {
    if (error?.name === 'TimeoutError') throw error
    if (error?.message === 'Google belum memberi izin akses Google Drive.') throw error
    throw new Error(friendlySignInError(error), { cause: error })
  }
}

export function readConnectedAccount() {
  try {
    const raw = globalThis.localStorage?.getItem(ACCOUNT_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export async function disconnectGoogleDrive() {
  const webToken = cached?.accessToken
  cached = null
  try { globalThis.localStorage?.removeItem(ACCOUNT_KEY) } catch { /* Tidak wajib. */ }
  if (webToken && !Capacitor.isNativePlatform()) { revokeWebToken(webToken); return }
  try { const GoogleAuth = await loadAuth(); await GoogleAuth.signOut() } catch { /* Sesi lokal sudah dihapus. */ }
}

/** Token yang masih berlaku; bila habis, masuk ulang (akan memunculkan dialog Google). */
async function getToken() {
  if (cached && cached.expiresAt - TOKEN_MARGIN_MS > Date.now()) return cached.accessToken
  await connectGoogleDrive()
  return cached.accessToken
}

export function driveClient() {
  return createDriveClient({ getToken })
}

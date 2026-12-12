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

export const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
export const DRIVE_FILE_PREFIX = 'accupro-backup-'
const API_ROOT = 'https://www.googleapis.com'
const TOKEN_MARGIN_MS = 5 * 60_000
export const ACCOUNT_KEY = 'accupro.google-drive.account.v1'

export function googleDriveConfigured() {
  return Boolean(import.meta.env?.VITE_GOOGLE_WEB_CLIENT_ID)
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

/**
 * Klien Drive dengan dependensi yang bisa diganti (untuk tes).
 * getToken() harus mengembalikan access token yang masih berlaku.
 */
export function createDriveClient({ fetchImpl = (...args) => globalThis.fetch(...args), getToken, randomId = () => globalThis.crypto.randomUUID().replace(/-/g, '') }) {
  async function request(path, { method = 'GET', headers = {}, body } = {}) {
    const token = await getToken()
    const response = await fetchImpl(`${API_ROOT}${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...headers }, body })
    if (response.status === 401) throw new SessionExpiredError()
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

export class SessionExpiredError extends Error {
  constructor() {
    super('Sesi Google Drive berakhir. Ketuk lagi untuk masuk ulang.')
    this.name = 'SessionExpiredError'
  }
}

/* ----------------------- Sesi di aplikasi Android ----------------------- */

let cached = null

async function loadAuth() {
  const { GoogleAuth } = await import('@southdevs/capacitor-google-auth')
  return GoogleAuth
}

/** Masuk Google dan meminta izin Drive appdata. Dipanggil dari ketukan pengguna. */
export async function connectGoogleDrive() {
  const GoogleAuth = await loadAuth()
  const user = await GoogleAuth.signIn({
    serverClientId: import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID,
    scopes: [DRIVE_APPDATA_SCOPE],
    grantOfflineAccess: false,
  })
  const accessToken = user?.authentication?.accessToken
  if (!accessToken) throw new Error('Google belum memberi izin akses Google Drive.')
  cached = { accessToken, expiresAt: Date.now() + 55 * 60_000 }
  const email = user?.email ?? ''
  try { globalThis.localStorage?.setItem(ACCOUNT_KEY, JSON.stringify({ email })) } catch { /* Tidak wajib. */ }
  return { email }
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
  cached = null
  try { globalThis.localStorage?.removeItem(ACCOUNT_KEY) } catch { /* Tidak wajib. */ }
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

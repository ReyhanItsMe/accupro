/** Backup browser: hanya DATA browser, bukan lisensi atau database SQLite.
 * Cadangan JSON browser terpisah dari SQLite Go; scheduler dan cloud belum tersedia.
 */
import { SETTINGS_KEY, refreshSettings, getSettings } from './settingsService.js'
import { isTauri } from './tauriBridge.js'
import * as AndroidFs from './nativeFiles.js'
import { withAndroidPicker } from '../hooks/useSecurity.js'

const RECORD_KEYS = ['invoice', 'bills', 'receivable', 'payable'].map(kind => `accupro.records.${kind}`)
export const JOURNALS_KEY = 'accupro.journals.local'
export const RATE_KEY = 'accupro.rate.usd-idr'
export const BACKUP_KEYS = [JOURNALS_KEY, ...RECORD_KEYS, SETTINGS_KEY, 'accupro.dashboard.quickActions', RATE_KEY]
const FORMAT = 'accupro-browser-backup'

function readJSON(key, fallback) {
  try { const raw = localStorage.getItem(key); return raw === null ? fallback : JSON.parse(raw) }
  catch { return fallback }
}

export function createBackup() {
  return {
    format: FORMAT, version: 2, exportedAt: new Date().toISOString(),
    scope: 'browser-local-data',
    data: Object.fromEntries(BACKUP_KEYS.map(key => [key, readJSON(key, key === SETTINGS_KEY ? getSettings() : key === RATE_KEY ? null : [])])),
  }
}

/** Portable browser-only backup: authenticated encryption, fresh 144-bit code per file.
 * This encrypts the exported JSON, not the browser's live localStorage.
 */
const ENCRYPTED_FORMAT = 'accupro-encrypted-browser-backup'
const encode = bytes => {
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const decode = text => {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) throw new Error('Kode pemulihan atau file cadangan tidak valid.')
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(binary, ch => ch.charCodeAt(0))
}
const backupCrypto = () => {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) throw new Error('File cadangan hanya bisa dibuat dari aplikasi AccuPro atau halaman yang aman (HTTPS).')
  return globalThis.crypto
}
async function backupKey(code, salt) {
  const crypto = backupCrypto()
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', iterations: 250000, salt }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
export async function encryptBrowserBackup(plain = createBackup()) {
  const crypto = backupCrypto()
  const code = encode(crypto.getRandomValues(new Uint8Array(18)))
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plaintext = new TextEncoder().encode(JSON.stringify(plain))
  if (plaintext.length > 15_000_000) throw new Error('File cadangan terlalu besar (maksimal 15 MB).')
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(ENCRYPTED_FORMAT) }, await backupKey(code, salt), plaintext)
  return { recoveryCode: code, envelope: { format: ENCRYPTED_FORMAT, version: 1, salt: encode(salt), iv: encode(iv), ciphertext: encode(new Uint8Array(encrypted)) } }
}
export async function decryptBrowserBackup(envelope, code) {
  if (!envelope || envelope.format !== ENCRYPTED_FORMAT || envelope.version !== 1 || typeof code !== 'string' || code.length < 20) throw new Error('Kode pemulihan atau jenis file cadangan tidak valid.')
  const salt = decode(envelope.salt); const iv = decode(envelope.iv); const ciphertext = decode(envelope.ciphertext)
  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length > 16_000_000) throw new Error('Ukuran atau isi file cadangan tidak sesuai.')
  try {
    const plain = await backupCrypto().subtle.decrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(ENCRYPTED_FORMAT) }, await backupKey(code.trim(), salt), ciphertext)
    return validateBackup(JSON.parse(new TextDecoder().decode(plain)))
  } catch { throw new Error('Kode pemulihan salah atau file cadangan rusak.') }
}

/** Save dialog bila didukung; selain itu browser mengunduh ke folder unduhan default. */
export async function saveBackupFile() {
  const { envelope, recoveryCode } = await encryptBrowserBackup()
  const content = JSON.stringify(envelope)
  const filename = `accupro-browser-${new Date().toISOString().slice(0, 10)}.apjson`
  if (isTauri() && /Android/i.test(navigator.userAgent)) {
    const uri = await withAndroidPicker(() => AndroidFs.showSaveFilePicker(filename, 'application/json'))
    if (!uri) throw new DOMException('Simpan dibatalkan', 'AbortError')
    await AndroidFs.writeTextFile(uri, content)
    if (await AndroidFs.readTextFile(uri) !== content) throw new Error('File cadangan belum tersimpan dengan benar. Jangan hapus data di HP ini.')
    return { mode: 'folder', recoveryCode }
  }
  if (typeof window.showSaveFilePicker === 'function') {
    const handle = await window.showSaveFilePicker({ suggestedName: filename, types: [{ description: 'File cadangan data tambahan AccuPro', accept: { 'application/json': ['.apjson'] } }] })
    const stream = await handle.createWritable()
    await stream.write(content)
    await stream.close()
    return { mode: 'folder', recoveryCode }
  }
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
  return { mode: 'downloads', recoveryCode }
}

/** V1 dari 0.8–0.9 ditransformasikan ke skema V2 tanpa menimpa preferensi yang sudah ada. */
export function validateBackup(parsed) {
  if (!parsed || parsed.format !== FORMAT || ![1, 2].includes(parsed.version) || !parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) throw new Error('File ini bukan cadangan AccuPro yang valid.')
  const data = parsed.data
  for (const key of [JOURNALS_KEY, ...RECORD_KEYS]) {
    if (!Array.isArray(data[key])) throw new Error('Data jurnal atau catatan dalam file cadangan tidak sesuai.')
  }
  for (const item of data[JOURNALS_KEY]) {
    if (!item || typeof item.id !== 'string' || typeof item.date !== 'string' || typeof item.description !== 'string' || !Array.isArray(item.lines) || item.lines.some(line => !line || typeof line.accountCode !== 'string' || !Number.isFinite(line.debit) || !Number.isFinite(line.credit))) throw new Error('Ada jurnal yang tidak sesuai di file cadangan.')
  }
  for (const key of RECORD_KEYS) for (const item of data[key]) {
    if (!item || typeof item.id !== 'string' || typeof item.party !== 'string' || typeof item.note !== 'string' || typeof item.due !== 'string' || !Number.isFinite(item.amount)) throw new Error('Ada catatan yang tidak sesuai di file cadangan.')
  }
  if (parsed.version === 2) {
    const prefs = data[SETTINGS_KEY]
    if (!prefs || typeof prefs !== 'object' || Array.isArray(prefs) || !prefs.business || typeof prefs.business !== 'object' || Array.isArray(prefs.business) || !prefs.format || typeof prefs.format !== 'object' || Array.isArray(prefs.format) || !prefs.fiscal || typeof prefs.fiscal !== 'object' || Array.isArray(prefs.fiscal) || !prefs.autoBackup || typeof prefs.autoBackup !== 'object') throw new Error('Pengaturan dalam file cadangan tidak sesuai.')
    if (['name', 'kind', 'address', 'phone', 'taxId', 'shopName', 'cashierLabel', 'receiptFooter'].some(key => typeof prefs.business[key] !== 'string') || !['Rp', 'IDR', 'none'].includes(prefs.format.symbol) || !['0', '2'].includes(prefs.format.decimals) || !['id-ID', 'en-US'].includes(prefs.format.separators) || !/^(?:[1-9]|1[0-2])$/.test(String(prefs.fiscal.startMonth)) || !prefs.fiscal.openingDrafts || typeof prefs.fiscal.openingDrafts !== 'object' || Array.isArray(prefs.fiscal.openingDrafts) || !['daily', 'weekly', 'monthly'].includes(prefs.autoBackup.interval)) throw new Error('Isi pengaturan dalam file cadangan tidak sesuai.')
    if (!Array.isArray(data['accupro.dashboard.quickActions']) || data['accupro.dashboard.quickActions'].some(id => typeof id !== 'string')) throw new Error('Urutan menu dalam file cadangan tidak sesuai.')
    const rate = data[RATE_KEY]
    if (rate !== null && (!rate || typeof rate !== 'object' || !Number.isFinite(rate.rate) || rate.rate <= 0 || typeof rate.updatedAt !== 'string')) throw new Error('Data kurs dalam file cadangan tidak sesuai.')
    return Object.fromEntries(BACKUP_KEYS.map(key => [key, data[key]]))
  }
  // Backup lama hanya memuat 5 jenis catatan; pertahankan setelan, urutan shortcut & kurs saat ini.
  return Object.fromEntries(BACKUP_KEYS.map(key => [key, key in data ? data[key] : readJSON(key, key === SETTINGS_KEY ? getSettings() : key === RATE_KEY ? null : [])]))
}

export async function readBackupFile(file, recoveryCode = '') {
  if (!file || file.size > 22_000_000) throw new Error('Pilih file cadangan yang ukurannya tidak lebih dari 22 MB.')
  let parsed
  try { parsed = JSON.parse(await file.text()) } catch { throw new Error('File cadangan tidak dapat dibuka. Periksa kembali file yang dipilih.') }
  if (parsed?.format === ENCRYPTED_FORMAT) {
    if (!recoveryCode) throw new Error('Masukkan kode pemulihan untuk membuka file ini.')
    return decryptBrowserBackup(parsed, recoveryCode)
  }
  return validateBackup(parsed)
}

/** Penulisan best-effort atomic: rollback bila ada localStorage setItem yang gagal. */
export function restoreBackup(data) {
  const previous = Object.fromEntries(BACKUP_KEYS.map(key => [key, localStorage.getItem(key)]))
  try {
    for (const key of BACKUP_KEYS) {
      const value = JSON.stringify(data[key])
      localStorage.setItem(key, value)
    }
  } catch (error) {
    for (const key of BACKUP_KEYS) {
      try { if (previous[key] === null) localStorage.removeItem(key); else localStorage.setItem(key, previous[key]) } catch { /* kuota storage: lapor gagal di pemanggil */ }
    }
    throw error
  }
  refreshSettings()
}

export function resetFinancialData() {
  for (const key of [JOURNALS_KEY, ...RECORD_KEYS, RATE_KEY]) localStorage.removeItem(key)
  const current = getSettings()
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...current, fiscal: { ...current.fiscal, openingDrafts: {} } }))
  refreshSettings()
}

export function eraseAllLocalData() {
  for (const key of BACKUP_KEYS) localStorage.removeItem(key)
  refreshSettings()
  // Lisensi tersimpan di SQLite, bukan di localStorage browser.
}

export async function storageUsage() {
  const appBytes = BACKUP_KEYS.reduce((sum, key) => sum + (localStorage.getItem(key)?.length ?? 0) * 2, 0)
  let originBytes = null
  try { originBytes = (await navigator.storage?.estimate?.())?.usage ?? null } catch { /* tidak didukung */ }
  return { appBytes, originBytes, receiptCount: 0 } // foto struk belum disimpan secara permanen
}

export function formatBytes(bytes) {
  if (bytes === null) return 'Tidak tersedia'
  if (bytes < 1_000_000) return `${(bytes / 1_000).toFixed(1)} KB`
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`
}

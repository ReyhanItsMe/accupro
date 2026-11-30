/** Backup browser: hanya DATA aplikasi (bukan sesi login, token, PIN, atau kredensial).
 * Rust nanti mengimplementasikan dialog folder, scheduler, backup SQLite/foto dan Drive.
 */
import { SETTINGS_KEY, refreshSettings, getSettings } from './settingsService.js'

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

/** Save dialog bila didukung; selain itu browser mengunduh ke folder unduhan default. */
export async function saveBackupFile() {
  const content = JSON.stringify(createBackup(), null, 2)
  const filename = `accupro-backup-${new Date().toISOString().slice(0, 10)}.json`
  if (typeof window.showSaveFilePicker === 'function') {
    const handle = await window.showSaveFilePicker({ suggestedName: filename, types: [{ description: 'AccuPro JSON', accept: { 'application/json': ['.json'] } }] })
    const stream = await handle.createWritable()
    await stream.write(content)
    await stream.close()
    return 'folder'
  }
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
  return 'downloads'
}

/** V1 dari 0.8–0.9 ditransformasikan ke skema V2 tanpa menimpa preferensi yang sudah ada. */
export function validateBackup(parsed) {
  if (!parsed || parsed.format !== FORMAT || ![1, 2].includes(parsed.version) || !parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) throw new Error('Bukan backup AccuPro JSON yang valid.')
  const data = parsed.data
  for (const key of [JOURNALS_KEY, ...RECORD_KEYS]) {
    if (!Array.isArray(data[key])) throw new Error('Data jurnal atau catatan dalam backup tidak valid.')
  }
  for (const item of data[JOURNALS_KEY]) {
    if (!item || typeof item.id !== 'string' || typeof item.date !== 'string' || typeof item.description !== 'string' || !Array.isArray(item.lines) || item.lines.some(line => !line || typeof line.accountCode !== 'string' || !Number.isFinite(line.debit) || !Number.isFinite(line.credit))) throw new Error('Ada jurnal tidak valid di backup.')
  }
  for (const key of RECORD_KEYS) for (const item of data[key]) {
    if (!item || typeof item.id !== 'string' || typeof item.party !== 'string' || typeof item.note !== 'string' || typeof item.due !== 'string' || !Number.isFinite(item.amount)) throw new Error('Ada catatan tidak valid di backup.')
  }
  if (parsed.version === 2) {
    const prefs = data[SETTINGS_KEY]
    if (!prefs || typeof prefs !== 'object' || Array.isArray(prefs) || !prefs.business || typeof prefs.business !== 'object' || Array.isArray(prefs.business) || !prefs.format || typeof prefs.format !== 'object' || Array.isArray(prefs.format) || !prefs.fiscal || typeof prefs.fiscal !== 'object' || Array.isArray(prefs.fiscal) || !prefs.autoBackup || typeof prefs.autoBackup !== 'object') throw new Error('Preferensi dalam backup tidak valid.')
    if (['name', 'kind', 'address', 'phone', 'taxId', 'shopName', 'cashierLabel', 'receiptFooter'].some(key => typeof prefs.business[key] !== 'string') || !['Rp', 'IDR', 'none'].includes(prefs.format.symbol) || !['0', '2'].includes(prefs.format.decimals) || !['id-ID', 'en-US'].includes(prefs.format.separators) || !/^(?:[1-9]|1[0-2])$/.test(String(prefs.fiscal.startMonth)) || !prefs.fiscal.openingDrafts || typeof prefs.fiscal.openingDrafts !== 'object' || Array.isArray(prefs.fiscal.openingDrafts) || !['daily', 'weekly', 'monthly'].includes(prefs.autoBackup.interval)) throw new Error('Isi preferensi dalam backup tidak valid.')
    if (!Array.isArray(data['accupro.dashboard.quickActions']) || data['accupro.dashboard.quickActions'].some(id => typeof id !== 'string')) throw new Error('Urutan menu dalam backup tidak valid.')
    const rate = data[RATE_KEY]
    if (rate !== null && (!rate || typeof rate !== 'object' || !Number.isFinite(rate.rate) || rate.rate <= 0 || typeof rate.updatedAt !== 'string')) throw new Error('Kurs dalam backup tidak valid.')
    return Object.fromEntries(BACKUP_KEYS.map(key => [key, data[key]]))
  }
  // Backup lama hanya memuat 5 jenis catatan; pertahankan setelan, urutan shortcut & kurs saat ini.
  return Object.fromEntries(BACKUP_KEYS.map(key => [key, key in data ? data[key] : readJSON(key, key === SETTINGS_KEY ? getSettings() : key === RATE_KEY ? null : [])]))
}

export async function readBackupFile(file) {
  if (!file || file.size > 10_000_000) throw new Error('Pilih file JSON dengan ukuran maksimal 10 MB.')
  let parsed
  try { parsed = JSON.parse(await file.text()) } catch { throw new Error('File bukan JSON yang bisa dibaca.') }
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
  // accupro.session sengaja tidak dihapus di sini: bukan penghapusan akun server.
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

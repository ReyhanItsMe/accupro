/**
 * Cadangan otomatis di HP ini. Dicek setiap kali aplikasi dibuka: bila jadwal sudah lewat,
 * backend membuat cadangan terjadwal (5 terbaru disimpan). Tidak berjalan di web.
 */
import { callBackend, isRealBackend } from './tauriBridge.js'
import { registerBackupCompleted } from './localNotifications.js'

export const AUTO_BACKUP_KEY = 'accupro.auto-backup.v1'
export const AUTO_BACKUP_INTERVALS = Object.freeze([1, 7, 14, 30])
const DAY_MS = 86_400_000

function defaultStorage() {
  try { return globalThis.localStorage } catch { return null }
}

export function normalizeAutoBackup(raw = {}) {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const interval = Number(value.intervalDays)
  return {
    enabled: value.enabled === true,
    intervalDays: AUTO_BACKUP_INTERVALS.includes(interval) ? interval : 7,
    lastRunAt: Number.isFinite(value.lastRunAt) ? value.lastRunAt : null,
    lastError: typeof value.lastError === 'string' ? value.lastError : null,
    lastErrorAt: Number.isFinite(value.lastErrorAt) ? value.lastErrorAt : null,
    lastFile: typeof value.lastFile === 'string' ? value.lastFile : null,
  }
}

export function readAutoBackupSettings(storage = defaultStorage()) {
  try {
    const raw = storage?.getItem(AUTO_BACKUP_KEY)
    return normalizeAutoBackup(raw ? JSON.parse(raw) : {})
  } catch {
    return normalizeAutoBackup({})
  }
}

export function writeAutoBackupSettings(next, storage = defaultStorage()) {
  const value = normalizeAutoBackup(next)
  try { storage?.setItem(AUTO_BACKUP_KEY, JSON.stringify(value)) } catch { /* Penyimpanan dibatasi: pengaturan hanya berlaku sesi ini. */ }
  return value
}

/** Jadwal sudah lewat (atau belum pernah berjalan) dan fitur aktif. */
export function isAutoBackupDue(settings, now = Date.now()) {
  if (!settings.enabled) return false
  if (settings.lastRunAt === null) return true
  return now - settings.lastRunAt >= settings.intervalDays * DAY_MS
}

let running = false

/**
 * Membuat cadangan bila jadwal sudah lewat. Gagal tidak menghentikan aplikasi: pesan disimpan
 * dan ditampilkan di halaman Penyimpanan, lalu dicoba lagi saat aplikasi dibuka berikutnya.
 */
export async function runAutoBackupIfDue({
  now = Date.now(),
  storage = defaultStorage(),
  backup = () => callBackend('backup_database_auto'),
  platformReady = isRealBackend(),
  markBackupDone = registerBackupCompleted,
} = {}) {
  if (!platformReady) return { status: 'skipped' }
  const settings = readAutoBackupSettings(storage)
  if (!isAutoBackupDue(settings, now)) return { status: 'not-due' }
  if (running) return { status: 'busy' }
  running = true
  try {
    const file = await backup()
    writeAutoBackupSettings({ ...settings, lastRunAt: now, lastError: null, lastErrorAt: null, lastFile: typeof file === 'string' ? file : null }, storage)
    await markBackupDone({ now: new Date(now) }).catch(() => {})
    return { status: 'done', file }
  } catch (error) {
    const message = error?.message || 'Gagal membuat cadangan otomatis.'
    writeAutoBackupSettings({ ...settings, lastError: message, lastErrorAt: now }, storage)
    return { status: 'failed', error: message }
  } finally {
    running = false
  }
}

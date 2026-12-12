/**
 * Izin yang diminta sekali di awal, saat aplikasi pertama kali dibuka di Android.
 *
 * - Notifikasi: pengingat jatuh tempo, stok, dan cadangan (POST_NOTIFICATIONS).
 * - Alarm tepat waktu: agar pengingat tidak telat (SCHEDULE_EXACT_ALARM, Android 12 ke atas).
 * - Penyimpanan lama: hanya Android 12 ke bawah; Android 13 ke atas memakai pemilih foto sistem
 *   yang tidak memerlukan izin galeri, jadi izin ini tidak diminta di sana.
 *
 * Kamera tidak diminta di sini: Scan Struk membuka kamera lewat aplikasi kamera sistem.
 * Di web dan desktop tidak ada langkah ini.
 */
import { Capacitor } from '@capacitor/core'
import { Filesystem } from '@capacitor/filesystem'
import { getNotificationPermissionState, readExactAlarmState, requestExactAlarmPermission, requestReminderPermissions } from './localNotifications.js'

export const PERMISSIONS_INTRO_KEY = 'accupro.permissions.intro.v1'

export function isStartupPermissionPlatform() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
}

export function isStartupPermissionsDone() {
  try { return localStorage.getItem(PERMISSIONS_INTRO_KEY) === 'done' } catch { return false }
}

export function markStartupPermissionsDone(result = null) {
  try {
    localStorage.setItem(PERMISSIONS_INTRO_KEY, 'done')
    if (result) localStorage.setItem(`${PERMISSIONS_INTRO_KEY}.result`, JSON.stringify(result))
  } catch {
    // Penyimpanan lokal mungkin dibatasi; layar hanya akan tampil lagi pada peluncuran berikutnya.
  }
}

async function readStorage() {
  try {
    const result = await Filesystem.checkPermissions()
    return result.publicStorage ?? 'unavailable'
  } catch {
    return 'unavailable'
  }
}

/** Keadaan izin saat ini, untuk ditampilkan di layar izin. Tidak memunculkan dialog. */
export async function readStartupPermissions() {
  if (!isStartupPermissionPlatform()) return { notifications: 'web', exactAlarm: 'unavailable', storage: 'unavailable' }
  const [notifications, exactAlarm, storage] = await Promise.all([
    getNotificationPermissionState(),
    readExactAlarmState(),
    readStorage(),
  ])
  return { notifications, exactAlarm, storage }
}

/**
 * Meminta izin satu per satu. Setiap langkah dibungkus sendiri, sehingga satu izin yang ditolak
 * tidak membatalkan yang lain. Mengembalikan keadaan akhir untuk ditampilkan.
 */
export async function requestStartupPermissions() {
  const result = { notifications: 'unavailable', exactAlarm: 'unavailable', storage: 'unavailable' }
  try { result.notifications = await requestReminderPermissions() } catch { result.notifications = 'unavailable' }
  // Hanya membuka pengaturan alarm bila belum diizinkan, supaya tidak mengganggu pengguna yang sudah memberi izin.
  const alarmNow = await readExactAlarmState()
  if (alarmNow === 'granted') result.exactAlarm = 'granted'
  else {
    try { result.exactAlarm = await requestExactAlarmPermission() } catch { result.exactAlarm = 'unavailable' }
  }
  if ((await readStorage()) === 'prompt') {
    try {
      const asked = await Filesystem.requestPermissions()
      result.storage = asked.publicStorage ?? 'unavailable'
    } catch {
      result.storage = 'unavailable'
    }
  } else {
    result.storage = await readStorage()
  }
  markStartupPermissionsDone(result)
  return result
}

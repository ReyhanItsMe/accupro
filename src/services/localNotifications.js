import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { callBackend, isRealBackend } from './tauriBridge.js'
import { lowStockProducts } from './stockAlerts.js'
import {
  DEFAULT_REMINDER_SETTINGS,
  buildLocalNotificationSchedule,
  normalizeReminderSettings,
} from './notificationSchedule.js'

const PREFERENCES_KEY = 'accupro.local-notification-preferences.v1'
const BACKUP_METADATA_KEY = 'accupro.backup-reminder-metadata.v1'
const SOURCE_CACHE_KEY = 'accupro.notification-source-cache.v1'
const LAST_SYNC_KEY = 'accupro.local-notifications-last-sync.v1'
const SETTINGS_KEY = 'accupro.settings.v1'
const CHANNEL_ID = 'accupro-reminders'
const MAX_SCHEDULED = 60
const OWNED_ID_MIN = 1_500_000_000
const OWNED_ID_MAX = 1_999_999_999
const LOCKED_TITLE = 'Pengingat AccuPro'
const LOCKED_BODY = 'Ada pengingat AccuPro. Buka aplikasi untuk melihatnya.'
let syncQueue = Promise.resolve()
let actionListenerPromise
let desiredAppLocked = false

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : JSON.parse(raw)
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value))
}

function readSettings() {
  const preferences = readJson(PREFERENCES_KEY, DEFAULT_REMINDER_SETTINGS)
  const backup = readJson(BACKUP_METADATA_KEY, {})
  return normalizeReminderSettings({
    ...(preferences && typeof preferences === 'object' ? preferences : {}),
    ...(backup && typeof backup === 'object' ? backup : {}),
  })
}

function readSourceCache() {
  const value = readJson(SOURCE_CACHE_KEY, null)
  if (!value || typeof value !== 'object') return { available: false, sources: {} }
  return {
    available: true,
    sources: {
      receivables: Array.isArray(value.receivables) ? value.receivables : [],
      payables: Array.isArray(value.payables) ? value.payables : [],
    },
  }
}

function isOwnedId(id) {
  return Number.isInteger(Number(id)) && Number(id) >= OWNED_ID_MIN && Number(id) <= OWNED_ID_MAX
}

function localDateOnly() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

async function cancelOwnedPending() {
  const pending = await LocalNotifications.getPending()
  const ours = pending.notifications.filter(notification => isOwnedId(notification.id))
  if (ours.length) await LocalNotifications.cancel({ notifications: ours.map(({ id }) => ({ id })) })
  return ours
}

async function removeOwnedDelivered() {
  try {
    const delivered = await LocalNotifications.getDeliveredNotifications()
    const ours = delivered.notifications.filter(notification => isOwnedId(notification.id))
    if (ours.length) await LocalNotifications.removeDeliveredNotifications({ notifications: ours })
  } catch (error) {
    console.warn('AccuPro: could not remove old delivered reminders while locking.', error)
  }
}

async function ensureNotificationChannel() {
  if (Capacitor.getPlatform() !== 'android') return
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Pengingat AccuPro',
      description: 'Jadwal jatuh tempo dan pengingat cadangan.',
      importance: 3,
      // Android may show notifications on its lock screen; the scheduled text
      // is redacted by AccuPro itself whenever the app's PIN gate is locked.
      visibility: 1,
      vibration: true,
    })
  } catch (error) {
    console.warn('AccuPro: notification channel not created; using the default channel.', error)
  }
}

async function readPermission() {
  try {
    return (await LocalNotifications.checkPermissions()).display
  } catch {
    return 'unavailable'
  }
}

export async function requestReminderPermissions() {
  if (!Capacitor.isNativePlatform()) return 'web'
  await ensureNotificationChannel()
  const permission = await LocalNotifications.checkPermissions()
  if (permission.display === 'granted' || permission.display === 'denied') return permission.display
  const result = await LocalNotifications.requestPermissions()
  return result.display
}

/** Status izin notifikasi tanpa memunculkan dialog. 'web' bila bukan aplikasi native. */
export async function getNotificationPermissionState() {
  if (!Capacitor.isNativePlatform()) return 'web'
  return readPermission()
}

/** Status alarm tepat waktu tanpa membuka pengaturan sistem. */
export async function readExactAlarmState() {
  if (Capacitor.getPlatform() !== 'android') return 'unavailable'
  try {
    return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm
  } catch {
    return 'unavailable'
  }
}

export async function requestExactAlarmPermission() {
  if (Capacitor.getPlatform() !== 'android') return 'unavailable'
  try {
    const result = await LocalNotifications.changeExactNotificationSetting()
    return result.exact_alarm
  } catch {
    return 'unavailable'
  }
}

async function loadOpenItems(kind) {
  const result = await callBackend('get_open_items', {
    kind,
    as_of: localDateOnly(),
  })
  return (result?.items ?? []).filter(item => Number(item.outstanding) > 0)
}

/** Stok menipis hanya dibaca saat toko (mode kasir) aktif dan backend tersedia. */
async function loadLowStock(settings) {
  const cashierMode = readJson(SETTINGS_KEY, null)?.business?.cashierMode === true
  if (!cashierMode || !isRealBackend() || !settings.stockReminders) return []
  try {
    const products = await callBackend('get_shop_products')
    return lowStockProducts(products, settings.stockAlertThreshold)
  } catch {
    return []
  }
}

async function loadSources() {
  const cached = readSourceCache()
  const [arResult, apResult] = await Promise.all([
    loadOpenItems('AR').then(value => ({ ok: true, value })).catch(() => ({ ok: false, value: null })),
    loadOpenItems('AP').then(value => ({ ok: true, value })).catch(() => ({ ok: false, value: null })),
  ])
  const sources = {
    receivables: arResult.ok ? arResult.value : cached.sources.receivables ?? [],
    payables: apResult.ok ? apResult.value : cached.sources.payables ?? [],
  }
  if (arResult.ok || apResult.ok || !cached.available) {
    // Keep only due date, category, and an aggregate count in the lock-state
    // cache. Never persist party names, descriptions, or monetary amounts here.
    try {
      writeJson(SOURCE_CACHE_KEY, {
        receivables: summarizeForLockedSchedule(sources.receivables),
        payables: summarizeForLockedSchedule(sources.payables),
      })
    } catch (error) {
      console.warn('AccuPro: private lock-state reminder cache could not be saved.', error)
    }
  }
  return sources
}

function summarizeForLockedSchedule(items) {
  const counts = new Map()
  for (const item of items ?? []) {
    if (!item || !(Number(item.outstanding) > 0) || typeof item.due_date !== 'string') continue
    counts.set(item.due_date, (counts.get(item.due_date) ?? 0) + 1)
  }
  return [...counts.entries()].map(([due_date, reminderCount]) => ({ due_date, reminderCount, outstanding: 1 }))
}

function lockedFallbackFromPending(pending) {
  const now = new Date()
  return pending.flatMap(notification => {
    const atValue = notification.schedule?.at
    const at = atValue instanceof Date ? atValue : atValue ? new Date(atValue) : null
    if (!at || Number.isNaN(at.getTime()) || at <= now) return []
    return [{
      id: Number(notification.id),
      title: LOCKED_TITLE,
      body: LOCKED_BODY,
      schedule: { at, allowWhileIdle: true },
      channelId: CHANNEL_ID,
      extra: { category: 'reminder', path: '/notifications' },
    }]
  })
}

async function backupReminderSettings() {
  const settings = readSettings()
  if (!settings.backupReminders || settings.backupReminderStartedAt) return settings
  const next = { ...settings, backupReminderStartedAt: Date.now() }
  writeJson(BACKUP_METADATA_KEY, {
    backupReminderStartedAt: next.backupReminderStartedAt,
    lastBackupAt: next.lastBackupAt ?? null,
  })
  return next
}

function coalesceAtSameTime(notifications) {
  const groups = new Map()
  for (const notification of notifications) {
    const key = notification.schedule.at.getTime()
    const group = groups.get(key) ?? []
    group.push(notification)
    groups.set(key, group)
  }
  return [...groups.values()].map(group => {
    if (group.length === 1) return group[0]
    const categories = [...new Set(group.map(notification => notification.extra?.category).filter(Boolean))]
    const paths = [...new Set(group.map(notification => notification.extra?.path).filter(Boolean))]
    return {
      ...group[0],
      title: group[0].title === LOCKED_TITLE ? LOCKED_TITLE : 'Pengingat AccuPro',
      body: [...new Set(group.map(notification => notification.body))].join(' '),
      extra: {
        category: categories.length === 1 ? categories[0] : 'reminder',
        categories,
        path: paths.length === 1 ? paths[0] : '/notifications',
      },
    }
  })
}

function limitSchedule(notifications) {
  const categories = notification => notification.extra?.categories ?? [notification.extra?.category]
  const important = notifications.filter(notification => categories(notification).some(category => ['backup'].includes(category)))
  const others = notifications.filter(notification => !categories(notification).some(category => ['backup'].includes(category)))
  return [...important, ...others.slice(0, Math.max(0, MAX_SCHEDULED - important.length))]
    .sort((a, b) => a.schedule.at - b.schedule.at || a.id - b.id)
    .map(notification => ({ ...notification, channelId: CHANNEL_ID }))
}

async function syncNow() {
  await ensureNotificationChannel()
  const settings = readSettings()
  const permission = await readPermission()
  if (!settings.enabled) {
    const old = await cancelOwnedPending()
    await removeOwnedDelivered()
    return { status: permission, scheduled: 0, cancelled: old.length }
  }
  if (permission !== 'granted') return { status: permission, scheduled: 0 }

  await backupReminderSettings()
  let appLocked = desiredAppLocked
  let cached = appLocked ? readSourceCache() : null
  let sources = appLocked
    ? (cached?.sources ?? { receivables: [], payables: [] })
    : await loadSources()
  const latestSettings = readSettings()
  appLocked = desiredAppLocked
  if (appLocked) {
    cached = readSourceCache()
    sources = cached.sources
  }
  // Stok hanya dibaca saat aplikasi terbuka. Cache kunci tidak menyimpan data produk.
  const stockItems = appLocked ? [] : await loadLowStock(latestSettings)
  let notifications = buildLocalNotificationSchedule({ ...sources, stockItems, settings: latestSettings, now: new Date(), appLocked })
  const pending = await cancelOwnedPending()
  // A lock can arrive while the unlocked source query is in flight. Rebuild
  // from the small, name-free cache immediately before persisting schedules.
  if (desiredAppLocked && !appLocked) {
    appLocked = true
    cached = readSourceCache()
    notifications = buildLocalNotificationSchedule({
      ...cached.sources,
      settings: readSettings(),
      now: new Date(),
      appLocked: true,
    })
  }
  if (appLocked && !cached?.available) {
    // If the first lock happens before a source snapshot exists, still redact
    // any old AccuPro reminders instead of leaving previously scheduled text.
    const fallback = lockedFallbackFromPending(pending)
    const scheduledIds = new Set(notifications.map(notification => notification.id))
    notifications = [...notifications, ...fallback.filter(notification => !scheduledIds.has(notification.id))]
  }
  notifications = limitSchedule(coalesceAtSameTime(notifications))
  if (notifications.length) await LocalNotifications.schedule({ notifications })
  if (desiredAppLocked && !appLocked) {
    // Cover a lock that landed during the native schedule() call itself.
    const racedPending = await cancelOwnedPending()
    const lockedCache = readSourceCache()
    let redacted = buildLocalNotificationSchedule({
      ...lockedCache.sources,
      settings: readSettings(),
      now: new Date(),
      appLocked: true,
    })
    if (!lockedCache.available) {
      const fallback = lockedFallbackFromPending(racedPending)
      const ids = new Set(redacted.map(notification => notification.id))
      redacted = [...redacted, ...fallback.filter(notification => !ids.has(notification.id))]
    }
    notifications = limitSchedule(coalesceAtSameTime(redacted))
    if (notifications.length) await LocalNotifications.schedule({ notifications })
  }
  if (desiredAppLocked) await removeOwnedDelivered()
  try { writeJson(LAST_SYNC_KEY, new Date().toISOString()) } catch { /* schedules are already persisted by Android */ }
  return { status: permission, scheduled: notifications.length }
}

/** Rebuild local schedules after data, settings, permissions, or app-lock state changes. */
export function syncLocalNotifications(options = {}) {
  if (!Capacitor.isNativePlatform()) return Promise.resolve({ status: 'web', scheduled: 0 })
  if (typeof options.appLocked === 'boolean') {
    desiredAppLocked = options.appLocked
    if (desiredAppLocked) {
      // Cancel details before awaiting the normal queue so an in-flight
      // unlocked refresh cannot leave visible text behind after PIN lock.
      void cancelOwnedPending().catch(() => {})
      void removeOwnedDelivered()
    }
  }
  const job = syncQueue.catch(() => {}).then(() => syncNow())
  syncQueue = job.catch(() => {})
  return job
}

export function getLocalNotificationSettings() {
  return Promise.resolve(readSettings())
}

export async function updateLocalNotificationSettings(patch) {
  const current = readSettings()
  const updated = normalizeReminderSettings({ ...current, ...patch })
  const settingsToSave = {
    enabled: updated.enabled,
    dueReminders: updated.dueReminders,
    receivableReminders: updated.receivableReminders,
    payableReminders: updated.payableReminders,
    dueOffsets: updated.dueOffsets,
    reminderTime: updated.reminderTime,
    backupReminders: updated.backupReminders,
    backupIntervalDays: updated.backupIntervalDays,
  }
  writeJson(PREFERENCES_KEY, settingsToSave)
  if (updated.backupReminders && !current.backupReminderStartedAt) {
    const oldBackup = readJson(BACKUP_METADATA_KEY, {})
    writeJson(BACKUP_METADATA_KEY, {
      ...(oldBackup && typeof oldBackup === 'object' ? oldBackup : {}),
      backupReminderStartedAt: Date.now(),
    })
  }
  return readSettings()
}

export async function registerBackupCompleted({ now = new Date() } = {}) {
  const settings = readSettings()
  const completedAt = now instanceof Date ? now.getTime() : new Date(now).getTime()
  if (!Number.isFinite(completedAt)) return
  writeJson(BACKUP_METADATA_KEY, {
    backupReminderStartedAt: settings.backupReminderStartedAt || completedAt,
    lastBackupAt: completedAt,
  })
}

export async function clearLocalNotificationData() {
  if (Capacitor.isNativePlatform()) {
    await cancelOwnedPending()
    await removeOwnedDelivered()
  }
  for (const key of [PREFERENCES_KEY, BACKUP_METADATA_KEY, SOURCE_CACHE_KEY, LAST_SYNC_KEY]) {
    try { localStorage.removeItem(key) } catch { /* keep clearing other reminder keys */ }
  }
}

export async function getReminderDiagnostics() {
  if (!Capacitor.isNativePlatform()) {
    return { platform: 'web', permission: 'unavailable', exactAlarm: 'unavailable', scheduledCount: 0 }
  }
  const [permission, pending, exact] = await Promise.all([
    readPermission(),
    LocalNotifications.getPending().catch(() => ({ notifications: [] })),
    Capacitor.getPlatform() === 'android'
      ? LocalNotifications.checkExactNotificationSetting().then(result => result.exact_alarm).catch(() => 'unavailable')
      : Promise.resolve('unavailable'),
  ])
  return {
    platform: Capacitor.getPlatform(),
    permission,
    exactAlarm: exact,
    scheduledCount: pending.notifications.filter(notification => isOwnedId(notification.id)).length,
  }
}

/** Install once near the router root so tapping a reminder can navigate even before PIN unlock. */
export function registerNotificationActionListener() {
  if (!Capacitor.isNativePlatform()) return Promise.resolve(null)
  if (actionListenerPromise) return actionListenerPromise
  actionListenerPromise = LocalNotifications.addListener('localNotificationActionPerformed', action => {
    const destination = action?.notification?.extra?.path ?? '/notifications'
    const allowed = new Set(['/notifications', '/storage', '/settings'])
    const path = allowed.has(destination) ? destination : '/notifications'
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('accupro:notification-opened', { detail: { path } }))
    }
  }).catch(error => {
    actionListenerPromise = null
    console.warn('AccuPro: notification action listener is unavailable.', error)
    return null
  })
  return actionListenerPromise
}

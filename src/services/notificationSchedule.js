export const DUE_REMINDER_OFFSETS = Object.freeze([7, 3, 1, 0])
export const LICENSE_REMINDER_OFFSETS = Object.freeze([30, 7, 3, 1, 0])
export const DEFAULT_REMINDER_SETTINGS = Object.freeze({
  enabled: true,
  dueReminders: true,
  receivableReminders: true,
  payableReminders: true,
  dueOffsets: Object.freeze([1, 0]),
  reminderTime: '09:00',
  licenseReminders: true,
  licenseOffsets: Object.freeze([7, 3, 1, 0]),
  backupReminders: true,
  backupIntervalDays: 30,
})

const DAY_MS = 24 * 60 * 60 * 1000
const LOCKED_TITLE = 'Pengingat AccuPro'
const LOCKED_BODY = 'Ada pengingat AccuPro. Buka aplikasi untuk melihatnya.'

function normalizedOffsets(value, allowed, fallback) {
  if (!Array.isArray(value)) return [...fallback]
  return [...new Set(value.map(Number).filter(offset => allowed.includes(offset)))].sort((a, b) => b - a)
}

function validTime(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : '09:00'
}

export function normalizeReminderSettings(raw = {}) {
  const settings = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  return {
    ...DEFAULT_REMINDER_SETTINGS,
    ...settings,
    enabled: settings.enabled !== false,
    dueReminders: settings.dueReminders !== false,
    receivableReminders: settings.receivableReminders !== false,
    payableReminders: settings.payableReminders !== false,
    dueOffsets: normalizedOffsets(settings.dueOffsets, DUE_REMINDER_OFFSETS, DEFAULT_REMINDER_SETTINGS.dueOffsets),
    reminderTime: validTime(settings.reminderTime),
    licenseReminders: settings.licenseReminders !== false,
    licenseOffsets: normalizedOffsets(settings.licenseOffsets, LICENSE_REMINDER_OFFSETS, DEFAULT_REMINDER_SETTINGS.licenseOffsets),
    backupReminders: settings.backupReminders !== false,
    backupIntervalDays: Math.max(7, Math.min(365, Math.round(Number(settings.backupIntervalDays) || DEFAULT_REMINDER_SETTINGS.backupIntervalDays))),
  }
}

function parseDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  const result = new Date(year, month - 1, day)
  return result.getFullYear() === year && result.getMonth() === month - 1 && result.getDate() === day ? result : null
}

function reminderDate(baseDate, daysBefore, time) {
  const [hours, minutes] = validTime(time).split(':').map(Number)
  return new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() - daysBefore, hours, minutes, 0, 0)
}

function addCalendarDays(date, days, time) {
  const [hours, minutes] = validTime(time).split(':').map(Number)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, hours, minutes, 0, 0)
}

function notificationId(key) {
  let hash = 2166136261
  for (const character of key) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  return 1_500_000_000 + ((hash >>> 0) % 500_000_000)
}

function dueLabel(daysBefore) {
  if (daysBefore === 0) return 'hari ini'
  if (daysBefore === 1) return 'besok'
  return `dalam ${daysBefore} hari`
}

function dateLabel(date) {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function rupiah(amount) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount)
}

function appendDueReminders(notifications, items, kind, settings, now, appLocked) {
  const enabled = kind === 'AR' ? settings.receivableReminders : settings.payableReminders
  if (!enabled || !settings.dueOffsets.length) return
  const groups = new Map()
  for (const item of items ?? []) {
    if (!item || !(Number(item.outstanding) > 0)) continue
    const due = parseDateOnly(item.due_date)
    if (!due) continue
    for (const daysBefore of settings.dueOffsets) {
      const at = reminderDate(due, daysBefore, settings.reminderTime)
      if (at <= now) continue
      const key = `${kind}:${item.due_date}:${daysBefore}`
      const current = groups.get(key) ?? { kind, date: item.due_date, daysBefore, at, count: 0, total: 0 }
      current.count += Math.max(1, Number(item.reminderCount) || 1)
      current.total += Math.max(0, Number(item.outstanding) || 0)
      groups.set(key, current)
    }
  }
  for (const group of groups.values()) {
    const label = group.kind === 'AR' ? 'invoice/piutang' : 'tagihan/utang'
    const detail = `${group.count} ${label} jatuh tempo ${dueLabel(group.daysBefore)} (${dateLabel(parseDateOnly(group.date))}) · sisa ${rupiah(group.total)}. Buka Notifikasi untuk rincian.`
    notifications.push({
      id: notificationId(`due:${group.kind}:${group.date}:${group.daysBefore}`),
      title: appLocked ? LOCKED_TITLE : 'Pengingat jatuh tempo',
      body: appLocked ? LOCKED_BODY : detail,
      schedule: { at: group.at, allowWhileIdle: true },
      extra: { category: 'due', path: '/notifications' },
    })
  }
}

function expiryDate(expiresAt) {
  if (typeof expiresAt === 'number' && Number.isFinite(expiresAt)) {
    return new Date(expiresAt < 10_000_000_000 ? expiresAt * 1000 : expiresAt)
  }
  if (typeof expiresAt === 'string' && expiresAt.trim()) {
    const parsed = new Date(expiresAt)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }
  return null
}

function appendLicenseReminders(notifications, licenseStatus, settings, now, appLocked) {
  const expires = expiryDate(licenseStatus?.expires_at)
  if (!expires || Number.isNaN(expires.getTime()) || !settings.licenseOffsets.length) return
  for (const daysBefore of settings.licenseOffsets) {
    const at = reminderDate(expires, daysBefore, settings.reminderTime)
    if (at <= now) continue
    const when = daysBefore === 0 ? 'hari ini' : `dalam ${daysBefore} hari`
    notifications.push({
      id: notificationId(`license:${expires.getTime()}:${daysBefore}`),
      title: appLocked ? LOCKED_TITLE : 'Pengingat lisensi AccuPro',
      body: appLocked ? LOCKED_BODY : `Lisensi AccuPro berakhir ${when} (${dateLabel(expires)}). Buka Setelan untuk melihat pilihan perpanjangan.`,
      schedule: { at, allowWhileIdle: true },
      extra: { category: 'license', path: '/settings' },
    })
  }
}

export function nextBackupReminder(settings, now = new Date()) {
  const config = normalizeReminderSettings(settings)
  const startedAt = Number(settings?.backupReminderStartedAt)
  const lastBackupAt = Number(settings?.lastBackupAt)
  if (!Number.isFinite(startedAt) || startedAt <= 0) return null
  const hasBackup = Number.isFinite(lastBackupAt) && lastBackupAt > 0
  const intervalDays = config.backupIntervalDays
  const base = new Date(hasBackup ? lastBackupAt : startedAt)
  const firstOffset = hasBackup ? intervalDays : 7
  let nextAt = addCalendarDays(base, firstOffset, config.reminderTime)
  const current = now instanceof Date ? now : new Date(now)
  let guard = 0
  while (nextAt <= current && guard < 5000) {
    nextAt = addCalendarDays(nextAt, intervalDays, config.reminderTime)
    guard += 1
  }
  return nextAt > current ? nextAt : null
}

function appendBackupReminder(notifications, settings, now, appLocked) {
  if (!settings.backupReminders) return
  const at = nextBackupReminder(settings, now)
  if (!at || at <= now) return
  notifications.push({
    id: notificationId('backup-reminder'),
    title: appLocked ? LOCKED_TITLE : 'Pengingat cadangan AccuPro',
    body: appLocked ? LOCKED_BODY : 'Sudah waktunya membuat cadangan pembukuan secara manual. Buka Penyimpanan untuk membuatnya.',
    schedule: { at, allowWhileIdle: true },
    extra: { category: 'backup', path: '/storage' },
  })
}

export function buildLocalNotificationSchedule({
  receivables = [],
  payables = [],
  licenseStatus = null,
  settings = {},
  now = new Date(),
  appLocked = false,
} = {}) {
  const current = now instanceof Date ? now : new Date(now)
  const config = normalizeReminderSettings(settings)
  if (!config.enabled) return []
  const notifications = []
  if (config.dueReminders) {
    appendDueReminders(notifications, receivables, 'AR', config, current, appLocked)
    appendDueReminders(notifications, payables, 'AP', config, current, appLocked)
  }
  if (config.licenseReminders) appendLicenseReminders(notifications, licenseStatus, config, current, appLocked)
  appendBackupReminder(notifications, { ...settings, ...config }, current, appLocked)
  return notifications.sort((a, b) => a.schedule.at - b.schedule.at || a.id - b.id)
}

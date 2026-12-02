import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  DEFAULT_REMINDER_SETTINGS,
  buildLocalNotificationSchedule,
  nextBackupReminder,
  normalizeReminderSettings,
} from '../src/services/notificationSchedule.js'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const date = (day, hour = 8, minute = 0) => new Date(2026, 0, day, hour, minute, 0, 0)
const isoDate = day => `2026-01-${String(day).padStart(2, '0')}`

function dueNoticeOptions(overrides = {}) {
  return {
    receivables: [{ id: 'ar-1', party: 'Pelanggan Rahasia', due_date: isoDate(11), outstanding: 125000 }],
    payables: [{ id: 'ap-1', party: 'Pemasok Rahasia', due_date: isoDate(11), outstanding: 250000 }],
    now: date(10),
    settings: { ...DEFAULT_REMINDER_SETTINGS, dueOffsets: [1, 0], reminderTime: '09:00', ...overrides },
  }
}

test('jadwal awal memakai H-1 dan hari jatuh tempo pukul 09.00 serta dapat dikustomisasi', () => {
  assert.deepEqual(DEFAULT_REMINDER_SETTINGS.dueOffsets, [1, 0])
  assert.equal(DEFAULT_REMINDER_SETTINGS.reminderTime, '09:00')
  const defaults = buildLocalNotificationSchedule(dueNoticeOptions())
    .filter(item => item.extra.category === 'due')
  assert.equal(defaults.length, 4)
  assert.deepEqual(defaults.map(item => item.schedule.at.getDate()), [10, 10, 11, 11])
  assert.ok(defaults.every(item => item.schedule.at.getHours() === 9))

  const custom = buildLocalNotificationSchedule(dueNoticeOptions({ dueOffsets: [3, 1], reminderTime: '08:30' }))
    .filter(item => item.extra.category === 'due')
  assert.equal(custom.length, 2)
  assert.deepEqual(custom.map(item => item.schedule.at.getDate()), [10, 10])
  assert.ok(custom.every(item => item.schedule.at.getHours() === 8 && item.schedule.at.getMinutes() === 30))
})

test('jadwal dapat mematikan invoice atau tagihan secara terpisah dan mengabaikan pengaturan tidak valid', () => {
  const notifications = buildLocalNotificationSchedule({
    ...dueNoticeOptions({ payableReminders: false, dueOffsets: [999, 1, 1] }),
  }).filter(item => item.extra.category === 'due')
  assert.equal(notifications.length, 1)
  assert.equal(notifications[0].title, 'Pengingat jatuh tempo')
  assert.deepEqual(normalizeReminderSettings({ dueOffsets: [999, -1, 3, 3], reminderTime: '25:90' }).dueOffsets, [3])
  assert.equal(normalizeReminderSettings({ reminderTime: '25:90' }).reminderTime, '09:00')
})

test('pengingat ketika app terkunci hanya berisi pesan umum', () => {
  const notifications = buildLocalNotificationSchedule({
    ...dueNoticeOptions(),
    appLocked: true,
  }).filter(item => item.extra.category === 'due')
  assert.equal(notifications.length, 4)
  for (const notice of notifications) {
    assert.equal(notice.title, 'Pengingat AccuPro')
    assert.equal(notice.body, 'Ada pengingat AccuPro. Buka aplikasi untuk melihatnya.')
    assert.doesNotMatch(JSON.stringify(notice), /Pelanggan Rahasia|Pemasok Rahasia|125000|250000/)
  }
})

test('pengingat saat app terbuka menyebut kategori, tanggal, dan total tanpa nama pihak', () => {
  const notice = buildLocalNotificationSchedule(dueNoticeOptions())
    .find(item => item.extra.category === 'due')
  assert.match(notice.body, /invoice\/piutang/)
  assert.match(notice.body, /Rp/)
  assert.match(notice.body, /2026/)
  assert.doesNotMatch(notice.body, /Pelanggan Rahasia|Pemasok Rahasia/)
})

test('isi lisensi dan cadangan juga disamarkan setelah app terkunci', () => {
  const notifications = buildLocalNotificationSchedule({
    licenseStatus: { expires_at: date(12, 17).getTime() / 1000 },
    settings: {
      licenseOffsets: [1],
      backupReminders: true,
      backupReminderStartedAt: date(1).getTime(),
      lastBackupAt: date(1).getTime(),
      backupIntervalDays: 7,
    },
    now: date(10),
    appLocked: true,
  })
  assert.deepEqual(new Set(notifications.map(item => item.extra.category)), new Set(['license', 'backup']))
  assert.ok(notifications.every(item => item.title === 'Pengingat AccuPro' && item.body === 'Ada pengingat AccuPro. Buka aplikasi untuk melihatnya.'))
})

test('pengingat lisensi, cadangan manual, dan semua jadwal mengikuti pilihan pengguna', () => {
  const expiresAt = date(15, 17).getTime() / 1000
  const scheduled = buildLocalNotificationSchedule({
    licenseStatus: { expires_at: expiresAt },
    settings: {
      ...DEFAULT_REMINDER_SETTINGS,
      dueReminders: false,
      licenseOffsets: [3, 0],
      reminderTime: '10:15',
      backupReminders: true,
      backupReminderStartedAt: date(1, 8).getTime(),
      lastBackupAt: date(1, 8).getTime(),
      backupIntervalDays: 14,
    },
    now: date(10),
  })
  const license = scheduled.filter(item => item.extra.category === 'license')
  const backup = scheduled.find(item => item.extra.category === 'backup')
  assert.equal(license.length, 2)
  assert.ok(license.every(item => item.schedule.at.getHours() === 10 && item.schedule.at.getMinutes() === 15))
  assert.ok(backup)
  assert.equal(backup.schedule.at.getDate(), 15)
  assert.equal(backup.schedule.at.getHours(), 10)
  assert.equal(buildLocalNotificationSchedule({ settings: { enabled: false }, now: date(10) }).length, 0)
})

test('pengingat cadangan berikutnya menunggu tujuh hari bila belum pernah dibuat, lalu mengikuti interval pilihan', () => {
  const first = nextBackupReminder({ backupReminderStartedAt: date(1, 8).getTime(), reminderTime: '09:00' }, date(1))
  assert.equal(first.getDate(), 8)
  assert.equal(first.getHours(), 9)

  const repeated = nextBackupReminder({
    backupReminderStartedAt: date(1, 8).getTime(),
    backupIntervalDays: 30,
    reminderTime: '09:00',
  }, date(8, 10))
  assert.equal(repeated.getDate(), 7)
  assert.equal(repeated.getMonth(), 1)
  assert.equal(repeated.getHours(), 9)
})

test('pengingat tersinkron dengan izin native, penguncian app, transaksi, cadangan, dan ketukan notifikasi', () => {
  const service = read('src/services/localNotifications.js')
  const security = read('src/hooks/useSecurity.js')
  const openItems = read('src/pages/tools/OpenItemsPage.jsx')
  const storage = read('src/pages/settings/StoragePage.jsx')
  const dataPage = read('src/pages/settings/DataPage.jsx')
  const notificationsPage = read('src/pages/tools/NotificationsPage.jsx')
  const app = read('src/App.jsx')
  assert.match(service, /LocalNotifications\.requestPermissions\(\)/)
  assert.match(service, /LocalNotifications\.schedule\(/)
  assert.match(service, /channelId: CHANNEL_ID/)
  assert.match(service, /visibility: 1/)
  assert.match(service, /summarizeForLockedSchedule/)
  assert.match(service, /coalesceAtSameTime/)
  assert.match(dataPage, /clearLocalNotificationData/)
  assert.match(security, /syncReminderPrivacy\(next\)/)
  assert.match(security, /lock_app/)
  assert.match(openItems, /syncLocalNotifications\(\{ appLocked: false \}\)/)
  assert.match(storage, /registerBackupCompleted/)
  assert.match(notificationsPage, /dueOffsets/)
  assert.match(notificationsPage, /LICENSE_REMINDER_OFFSETS/)
  assert.match(notificationsPage, /type="time"/)
  assert.match(app, /accupro:notification-opened/)
  assert.match(app, /registerNotificationActionListener/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildMultipartBody, createDriveClient, DRIVE_APPDATA_SCOPE, DRIVE_FILE_PREFIX, driveFileName, SessionExpiredError } from '../src/services/googleDrive.js'
import { isAutoBackupDue, normalizeAutoBackup, runAutoBackupIfDue, AUTO_BACKUP_INTERVALS } from '../src/services/autoBackup.js'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: key => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    dump: () => Object.fromEntries(data),
  }
}

function fakeFetch(handler) {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, init })
    return handler(url, init)
  }
  return { fetchImpl, calls }
}

const jsonResponse = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body, arrayBuffer: async () => new ArrayBuffer(0) })

test('Drive access is limited to the app-data folder scope', () => {
  assert.equal(DRIVE_APPDATA_SCOPE, 'https://www.googleapis.com/auth/drive.appdata')
  assert.doesNotMatch(DRIVE_APPDATA_SCOPE, /auth\/drive$/)
})

test('file names carry the prefix that the listing query filters on', () => {
  const name = driveFileName(new Date('2026-12-12T05:30:00.123Z'))
  assert.equal(name, `${DRIVE_FILE_PREFIX}20261212T053000Z.apbak`)
  assert.ok(name.startsWith(DRIVE_FILE_PREFIX))
})

test('multipart body keeps the metadata first and the encrypted bytes unchanged', () => {
  const bytes = Uint8Array.from([0, 1, 2, 250, 255])
  const body = buildMultipartBody({ name: 'a.apbak', parents: ['appDataFolder'] }, bytes, 'BOUNDARY')
  const text = new TextDecoder('latin1').decode(body)
  assert.match(text, /^--BOUNDARY\r\nContent-Type: application\/json; charset=UTF-8\r\n\r\n\{"name":"a\.apbak","parents":\["appDataFolder"\]\}\r\n--BOUNDARY\r\nContent-Type: application\/octet-stream\r\n\r\n/)
  assert.ok(text.endsWith('\r\n--BOUNDARY--'))
  const start = body.length - 5 - '\r\n--BOUNDARY--'.length
  assert.deepEqual([...body.slice(start, start + 5)], [0, 1, 2, 250, 255])
})

test('upload sends a multipart request with the bearer token and the app-data parent', async () => {
  const { fetchImpl, calls } = fakeFetch(async () => jsonResponse({ id: 'f1', name: 'x.apbak' }))
  const client = createDriveClient({ fetchImpl, getToken: async () => 'TOKEN', randomId: () => 'abc' })
  const result = await client.upload(new Uint8Array([9]), 'x.apbak')
  assert.equal(result.id, 'f1')
  const [call] = calls
  assert.match(call.url, /^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\?uploadType=multipart/)
  assert.equal(call.init.method, 'POST')
  assert.equal(call.init.headers.Authorization, 'Bearer TOKEN')
  assert.equal(call.init.headers['Content-Type'], 'multipart/related; boundary=accupro' + 'abc')
  assert.match(new TextDecoder().decode(call.init.body), /"parents":\["appDataFolder"\]/)
})

test('listing only searches the app-data folder for AccuPro backups, newest first', async () => {
  const { fetchImpl, calls } = fakeFetch(async () => jsonResponse({ files: [{ id: 'a' }] }))
  const client = createDriveClient({ fetchImpl, getToken: async () => 'T' })
  const files = await client.list()
  assert.deepEqual(files, [{ id: 'a' }])
  const url = new URL(calls[0].url)
  assert.equal(url.searchParams.get('spaces'), 'appDataFolder')
  assert.equal(url.searchParams.get('orderBy'), 'createdTime desc')
  assert.equal(url.searchParams.get('q'), `name contains '${DRIVE_FILE_PREFIX}'`)
})

test('an expired token surfaces as SessionExpiredError so the user can sign in again', async () => {
  const { fetchImpl } = fakeFetch(async () => jsonResponse({}, 401))
  const client = createDriveClient({ fetchImpl, getToken: async () => 'OLD' })
  await assert.rejects(client.list(), error => error instanceof SessionExpiredError)
})

test('download and delete address one file by id', async () => {
  const { fetchImpl, calls } = fakeFetch(async (url, init) => (init.method === 'DELETE' ? { ok: true, status: 204 } : { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([7, 8]).buffer }))
  const client = createDriveClient({ fetchImpl, getToken: async () => 'T' })
  assert.deepEqual([...await client.download('id/1')], [7, 8])
  assert.match(calls[0].url, /\/drive\/v3\/files\/id%2F1\?alt=media$/)
  await client.remove('id-2')
  assert.equal(calls[1].init.method, 'DELETE')
  assert.match(calls[1].url, /\/drive\/v3\/files\/id-2$/)
})

test('auto backup is due only when enabled and the interval has passed', () => {
  const day = 86_400_000
  const base = normalizeAutoBackup({ enabled: true, intervalDays: 7, lastRunAt: 1_000 })
  assert.equal(isAutoBackupDue(base, 1_000 + 6 * day), false)
  assert.equal(isAutoBackupDue(base, 1_000 + 7 * day), true)
  assert.equal(isAutoBackupDue(normalizeAutoBackup({ enabled: false }), 0), false)
  assert.equal(isAutoBackupDue(normalizeAutoBackup({ enabled: true, lastRunAt: null }), 0), true)
})

test('auto backup intervals stay within the choices shown in the UI', () => {
  assert.deepEqual([...AUTO_BACKUP_INTERVALS], [1, 7, 14, 30])
  assert.equal(normalizeAutoBackup({ intervalDays: 3 }).intervalDays, 7)
})

test('runAutoBackupIfDue records the run and marks the reminder done', async () => {
  const storage = memoryStorage({ 'accupro.auto-backup.v1': JSON.stringify({ enabled: true, intervalDays: 1, lastRunAt: null }) })
  let marked = false
  const result = await runAutoBackupIfDue({
    now: 5_000,
    storage,
    platformReady: true,
    backup: async () => 'accupro-secure-backup-auto-x.apbak',
    markBackupDone: async () => { marked = true },
  })
  assert.equal(result.status, 'done')
  assert.equal(marked, true)
  const saved = JSON.parse(storage.dump()['accupro.auto-backup.v1'])
  assert.equal(saved.lastRunAt, 5_000)
  assert.equal(saved.lastError, null)
  assert.equal(saved.lastFile, 'accupro-secure-backup-auto-x.apbak')
})

test('a failed auto backup keeps the message and does not move the schedule', async () => {
  const storage = memoryStorage({ 'accupro.auto-backup.v1': JSON.stringify({ enabled: true, intervalDays: 7, lastRunAt: 1 }) })
  const result = await runAutoBackupIfDue({
    now: 10_000_000_000,
    storage,
    platformReady: true,
    backup: async () => { throw new Error('ruang penyimpanan penuh') },
  })
  assert.equal(result.status, 'failed')
  const saved = JSON.parse(storage.dump()['accupro.auto-backup.v1'])
  assert.equal(saved.lastRunAt, 1)
  assert.equal(saved.lastError, 'ruang penyimpanan penuh')
})

test('auto backup does nothing when disabled, not due, or outside the native app', async () => {
  let called = false
  const backup = async () => { called = true; return 'x' }
  const off = memoryStorage({ 'accupro.auto-backup.v1': JSON.stringify({ enabled: false }) })
  assert.equal((await runAutoBackupIfDue({ storage: off, platformReady: true, backup })).status, 'not-due')
  assert.equal((await runAutoBackupIfDue({ storage: memoryStorage(), platformReady: false, backup })).status, 'skipped')
  assert.equal(called, false)
})

test('the app runs the auto backup check once on start, and the backup screen shows the schedule', () => {
  assert.match(read('src/components/layout/AppShell.jsx'), /useEffect\(\(\) => \{ void runAutoBackupIfDue\(\)\.catch\(\(\) => \{\}\) \}, \[\]\)/)
  const storage = read('src/pages/settings/StoragePage.jsx')
  assert.match(storage, /id="auto-backup"/)
  assert.match(storage, /id="google-drive"/)
  assert.doesNotMatch(storage, /Pilih lokasi otomatis/)
})

test('the Go backend exposes the scheduled backup command', () => {
  const handlers = read('backend-go/internal/handlers/handlers.go')
  assert.match(handlers, /case "backup_database_auto":\n\t\treturn services\.SaveAutoBackup\(/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('one universal APK: the Go library is built for all four Android ABIs', () => {
  const workflow = read('.github/workflows/build.yml')
  assert.match(workflow, /gomobile bind -target=android\/arm,android\/arm64,android\/386,android\/amd64 /)
  assert.doesNotMatch(workflow, /gomobile bind -target=android\/arm64 /)
  // APK harus memuat keempat ABI; build gagal bila salah satunya hilang.
  for (const abi of ['armeabi-v7a', 'arm64-v8a', 'x86', 'x86_64']) {
    assert.match(workflow, new RegExp(`for abi in [^\\n]*\\b${abi}\\b`))
  }
  assert.match(workflow, /APK tidak memuat ABI/)
})

test('Gradle does not restrict or split ABIs, so no per-ABI APK is produced', () => {
  for (const file of ['android/app/build.gradle', 'android/build.gradle', 'android/variables.gradle']) {
    const gradle = read(file)
    assert.doesNotMatch(gradle, /abiFilters/, `${file} tidak boleh membatasi ABI`)
    assert.doesNotMatch(gradle, /splits\s*\{/, `${file} tidak boleh memecah APK per ABI`)
  }
})

test('backup section no longer shows a fake automatic backup with a disabled folder button', () => {
  const storage = read('src/pages/settings/StoragePage.jsx')
  assert.doesNotMatch(storage, /Pilih lokasi otomatis/)
  assert.doesNotMatch(storage, /setIntervalValue/)
  assert.doesNotMatch(storage, /settings\.autoBackup/)
  assert.match(storage, /id="backup-reminder"/)
  assert.match(storage, /updateLocalNotificationSettings\(patch\)/)
  assert.match(storage, /backupIntervalDays: Number\(e\.target\.value\)/)
})

test('reminder interval choices match what the notification scheduler accepts (minimum 7 days)', () => {
  const storage = read('src/pages/settings/StoragePage.jsx')
  const match = storage.match(/\[(\d+(?:, \d+)*)\]\.map\(days =>/)
  assert.ok(match, 'daftar pilihan hari harus ada')
  const days = match[1].split(', ').map(Number)
  assert.ok(Math.min(...days) >= 7)
  const scheduler = read('src/services/notificationSchedule.js')
  assert.match(scheduler, /Math\.max\(7, Math\.min\(365,/)
})

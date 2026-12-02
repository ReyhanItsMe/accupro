import test from 'node:test'
import assert from 'node:assert/strict'

const entries = new Map()
globalThis.localStorage = {
  getItem: key => entries.get(key) ?? null,
  setItem: (key, value) => entries.set(key, String(value)),
  removeItem: key => entries.delete(key),
}

const { DEFAULT_SETTINGS, SETTINGS_KEY, updateSettings, getSettings } = await import('../src/services/settingsService.js')
const { createBackup, validateBackup, encryptBrowserBackup, decryptBrowserBackup, restoreBackup, resetFinancialData, eraseAllLocalData, JOURNALS_KEY, RATE_KEY } = await import('../src/services/backupService.js')
const { formatRupiah } = await import('../src/utils/formatters.js')
const { readCachedRate, fetchUsdIdrRate } = await import('../src/services/rateService.js')

const entry = { id: 'J-1', date: '2026-11-30', description: 'Tes', lines: [
  { accountCode: '1-1000', debit: 100, credit: 0 }, { accountCode: '3-1000', debit: 0, credit: 100 },
] }
const record = { id: 'R-1', party: 'Toko', note: 'Nota', due: '2026-11-30', amount: 100 }

test('preferensi format mengubah tampilan, bukan nilai data', () => {
  updateSettings({ format: { symbol: 'IDR', decimals: '2', separators: 'en-US' } })
  assert.equal(formatRupiah(1234.56), 'IDR 1,234.56')
  updateSettings({ format: DEFAULT_SETTINGS.format })
  assert.equal(formatRupiah(1234.56), 'Rp 1.235')
})

test('backup v2 mencakup data & preferensi, tetapi tidak membawa kunci di luar data backup', () => {
  localStorage.setItem(JOURNALS_KEY, JSON.stringify([entry]))
  localStorage.setItem('accupro.records.invoice', JSON.stringify([record]))
  localStorage.setItem('thirdparty.unrelated', 'SECRET')
  const snapshot = createBackup()
  assert.equal(snapshot.version, 2)
  assert.equal(snapshot.data[JOURNALS_KEY][0].id, 'J-1')
  assert.equal(snapshot.data['accupro.records.invoice'][0].id, 'R-1')
  assert.ok(snapshot.data[SETTINGS_KEY].business)
  assert.equal(JSON.stringify(snapshot).includes('SECRET'), false)
  assert.equal(validateBackup(snapshot)[JOURNALS_KEY].length, 1)
})

test('backup JSON terenkripsi tidak memuat isi mentah dan menolak kode salah/tamper', async () => {
  const original = createBackup()
  const { envelope, recoveryCode } = await encryptBrowserBackup(original)
  assert.equal(recoveryCode.length, 24)
  assert.equal(envelope.format, 'accupro-encrypted-browser-backup')
  assert.doesNotMatch(JSON.stringify(envelope), /J-1|Toko|accupro.journals.local/)
  assert.deepEqual(await decryptBrowserBackup(envelope, recoveryCode), validateBackup(original))
  await assert.rejects(decryptBrowserBackup(envelope, 'x'.repeat(24)), /salah|rusak/)
  // Change a significant base64url character, not the final unused padding bits.
  const index = 4
  const altered = { ...envelope, ciphertext: `${envelope.ciphertext.slice(0, index)}${envelope.ciphertext[index] === 'A' ? 'B' : 'A'}${envelope.ciphertext.slice(index + 1)}` }
  await assert.rejects(decryptBrowserBackup(altered, recoveryCode), /salah|rusak/)
})

test('restore, reset keuangan, dan hapus semua data lokal tidak mengubah kunci browser lain', () => {
  const backup = validateBackup(createBackup())
  eraseAllLocalData()
  assert.equal(localStorage.getItem(JOURNALS_KEY), null)
  restoreBackup(backup)
  assert.equal(JSON.parse(localStorage.getItem(JOURNALS_KEY))[0].id, 'J-1')
  assert.ok(getSettings().business)
  resetFinancialData()
  assert.equal(localStorage.getItem(JOURNALS_KEY), null)
  assert.ok(localStorage.getItem(SETTINGS_KEY))
  eraseAllLocalData()
  assert.equal(localStorage.getItem(SETTINGS_KEY), null)
  assert.ok(localStorage.getItem('thirdparty.unrelated'))
})

test('backup lama v1 tetap bisa diimpor, JSON tidak valid ditolak', () => {
  const data = Object.fromEntries([JOURNALS_KEY, ...['invoice', 'bills', 'receivable', 'payable'].map(k => `accupro.records.${k}`)].map(k => [k, []]))
  assert.deepEqual(validateBackup({ format: 'accupro-browser-backup', version: 1, data })[JOURNALS_KEY], [])
  assert.throws(() => validateBackup({ format: 'accupro-browser-backup', version: 2, data }), /preferensi|Preferensi/i)
})

test('kurs USD-IDR hanya diterima dari respons valid dan disimpan sebagai cache', async () => {
  const oldFetch = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ result: 'success', base_code: 'USD', rates: { IDR: 17000 }, time_last_update_utc: '2026-11-30' }) })
  try {
    const rate = await fetchUsdIdrRate()
    assert.equal(rate.rate, 17000)
    assert.equal(readCachedRate().rate, 17000)
    assert.ok(localStorage.getItem(RATE_KEY))
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ result: 'success', base_code: 'EUR', rates: { IDR: 1 } }) })
    await assert.rejects(fetchUsdIdrRate(), /tidak valid/)
    assert.equal(readCachedRate().rate, 17000)
  } finally { globalThis.fetch = oldFetch }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { mockJournals } from '../src/services/mockData.js'
import { buildStatistics } from '../src/services/statisticsService.js'
import { filterByRange } from '../src/utils/reporting.js'

const today = new Date(2026, 10, 30)
const records = {
  invoice: [
    { id: 'a', amount: 100_000, paid: false, due: '2026-11-29' },
    { id: 'b', amount: 50_000, paid: true, due: '2026-12-03' },
  ],
  bills: [{ id: 'c', amount: 80_000, paid: false, due: '2026-12-05' }],
  receivable: [{ id: 'd', amount: 25_000, paid: false, due: '2026-12-12' }],
  payable: [null], // data lama/rusak tidak boleh menjatuhkan halaman
}

test('statistik menggabungkan jurnal dan catatan admin tanpa double count', () => {
  const stats = buildStatistics(mockJournals, records, today)
  assert.equal(stats.journalCount, 27)
  assert.equal(stats.cash.total, 18_900_000)
  assert.equal(stats.sheet.balanced, true)
  assert.equal(stats.series.length, 6)
  assert.equal(stats.adminOpenCount, 3)
  assert.equal(stats.adminOutstanding, 205_000)
  assert.equal(stats.overdueCount, 1)
  assert.equal(stats.dueSoonCount, 1)
  assert.equal(stats.administrative[3].count, 0)
})

test('filter bulanan hanya mengubah arus/laba, saldo neraca tetap kumulatif', () => {
  const nov = filterByRange(mockJournals, '2026-11-01', '2026-11-30')
  const all = buildStatistics(mockJournals, records, today)
  const filtered = buildStatistics(mockJournals, records, today, nov)
  assert.equal(filtered.sheet.totalAset, all.sheet.totalAset)
  assert.equal(filtered.cash.total, all.cash.total)
  assert.notEqual(filtered.income.labaBersih, all.income.labaBersih)
  assert.equal(filtered.periodCount, 4)
})

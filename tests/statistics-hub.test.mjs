import test from 'node:test'
import assert from 'node:assert/strict'
import {
  loadStatisticsSources, buildStatisticsView, summarizeShop, summarizeInventory, summarizePayroll,
  summarizeUmkm, summarizeBudget, summarizeBank, summarizeCalendar, summarizeCategories,
  buildTimeline, agingBuckets, receivablesFromSources, buildAlerts, sectionStatus, periodRange,
  summarizeCosting, UMKM_LIMIT,
} from '../src/services/statisticsHub.js'

const TODAY = new Date(2026, 10, 30) // 30 Nov 2026, zona lokal

const journals = [
  { id: 'j1', date: '2026-11-03', description: 'Penjualan', lines: [
    { accountCode: '1-1000', debit: 500000, credit: 0 },
    { accountCode: '4-1000', debit: 0, credit: 500000 },
  ] },
  { id: 'j2', date: '2026-11-20', description: 'Beli bahan', lines: [
    { accountCode: '5-1000', debit: 120000, credit: 0 },
    { accountCode: '1-1000', debit: 0, credit: 120000 },
  ] },
  { id: 'j3', date: '2026-10-05', description: 'Penjualan lama', lines: [
    { accountCode: '1-1000', debit: 300000, credit: 0 },
    { accountCode: '4-1000', debit: 0, credit: 300000 },
  ] },
]
const accounts = [{ code: '1-1000', name: 'Kas' }, { code: '4-1000', name: 'Pendapatan' }]

function fakeApi(overrides = {}) {
  const base = {
    listJournals: async () => journals,
    listAccounts: async () => accounts,
    readAdminRecords: () => ({ invoice: [], bills: [], receivable: [], payable: [] }),
    getReminderSettings: async () => ({ enabled: true, stockReminders: true }),
    loadCosting: async () => ({ ingredients: [], products: [] }),
    call: async name => { throw new Error(`unexpected ${name}`) },
  }
  return { ...base, ...overrides }
}

test('periode bulan memakai awal dan akhir bulan, "all" berhenti di hari ini', () => {
  assert.deepEqual(periodRange('2026-11', TODAY), { from: '2026-11-01', to: '2026-11-30' })
  assert.deepEqual(periodRange('all', TODAY), { from: '2000-01-01', to: '2026-11-30' })
})

test('mode uji: sumber backend ditandai unavailable, sumber lokal tetap dimuat', async () => {
  const loaded = await loadStatisticsSources(fakeApi(), { period: 'all', today: TODAY, isReal: false })
  assert.equal(loaded.sources.journals.status, 'ok')
  assert.equal(loaded.sources.shopReport.status, 'unavailable')
  assert.equal(loaded.sources.costing.status, 'unavailable')
  const view = buildStatisticsView(loaded, { today: TODAY })
  assert.equal(view.status.shop.status, 'unavailable')
  assert.equal(view.status.finance.status, 'ok')
  assert.equal(view.hasJournals, true)
})

test('satu sumber gagal tidak menjatuhkan bagian lain; bagian jadi partial', async () => {
  const api = fakeApi({
    call: async (name) => {
      if (name === 'get_shop_report') throw new Error('laporan rusak')
      if (name === 'get_shop_sales') return []
      if (name === 'get_shop_shift_history') return []
      if (name === 'get_shop_products') return []
      if (name === 'get_shop_customers') return []
      throw new Error(`unexpected ${name}`)
    },
  })
  const loaded = await loadStatisticsSources(api, { period: 'all', today: TODAY, isReal: true })
  assert.equal(loaded.sources.shopReport.status, 'error')
  assert.equal(loaded.sources.shopSales.status, 'ok')
  const view = buildStatisticsView(loaded, { today: TODAY })
  assert.equal(view.status.shop.status, 'partial')
  assert.deepEqual(view.status.shop.failed, ['shopReport'])
  assert.equal(view.status.shop.error.message, 'laporan rusak')
})

test('sectionStatus: error hanya bila semua sumber error, unavailable bila semua tidak tersedia', () => {
  const sources = {
    a: { status: 'error' }, b: { status: 'error' }, c: { status: 'unavailable' }, d: { status: 'unavailable' },
  }
  assert.equal(sectionStatus(sources, ['a', 'b']), 'error')
  assert.equal(sectionStatus(sources, ['c', 'd']), 'unavailable')
  assert.equal(sectionStatus(sources, ['a', 'c']), 'partial')
})

test('ringkasan kasir: pembayaran, produk terlaris, selisih shift, stok menipis', () => {
  const products = [
    { name: 'Kopi', tracks_stock: true, stock: 2 },
    { name: 'Teh', tracks_stock: true, stock: 0 },
    { name: 'Roti', tracks_stock: false, stock: 0 },
    { name: 'Lama', tracks_stock: true, stock: 1, stock_in_trash: true },
  ]
  const sales = [
    { id: 's1', number: 'P-1', total: 50000, status: 'COMPLETED', created_at: '2026-11-10T10:00:00', lines: [{ product_name: 'Kopi', quantity: 2 }] },
    { id: 's2', number: 'P-2', total: 20000, status: 'VOID', created_at: '2026-11-11T10:00:00', lines: [{ product_name: 'Kopi', quantity: 9 }] },
    { id: 's3', number: 'P-3', total: 30000, status: 'COMPLETED', created_at: '2026-10-11T10:00:00', lines: [{ product_name: 'Teh', quantity: 1 }] },
  ]
  const shifts = [
    { id: 'h1', cashier_label: 'Ani', closed_at: '2026-11-10T21:00:00', difference: -5000 },
    { id: 'h2', cashier_label: 'Budi', closed_at: '2026-11-11T21:00:00', difference: 2000 },
    { id: 'h3', cashier_label: 'Lama', closed_at: '2026-10-01T21:00:00', difference: -9000 },
  ]
  const report = {
    sales_count: 4, void_count: 1, return_count: 0, gross_sales: 100000, discount: 0, tax: 0,
    revenue: 100000, cogs: 40000, gross_profit: 60000, credit_sales: 0,
    payments: [{ method: 'CASH', amount: 70000 }, { method: 'QRIS', amount: 0 }], refunds: [],
  }
  const shop = summarizeShop({ report, sales, shifts, products, customers: [{ is_active: true }, { is_active: false }] }, '2026-11')
  assert.equal(shop.paymentMix.length, 1)
  assert.equal(shop.paymentMix[0].label, 'Tunai')
  assert.deepEqual(shop.topProducts, [{ label: 'Kopi', value: 2 }])
  assert.equal(shop.shifts.closedCount, 2)
  assert.equal(shop.shifts.shortage, 1)
  assert.equal(shop.shifts.over, 1)
  assert.equal(shop.shifts.net, -3000)
  assert.deepEqual(shop.outOfStock, [{ name: 'Teh' }])
  assert.deepEqual(shop.lowStock.map(p => p.name), ['Kopi', 'Teh'])
  assert.equal(shop.activeCustomers, 1)
  assert.equal(shop.trackedCount, 2)
})

test('ringkasan kasir tanpa data tidak melempar error', () => {
  const shop = summarizeShop({})
  assert.equal(shop.hasReport, false)
  assert.equal(shop.revenue, 0)
  assert.deepEqual(shop.paymentMix, [])
})

test('persediaan dan aset: nilai, habis, dan penyusutan', () => {
  const items = [
    { name: 'Gula', sku: 'G1', quantity: 0, total_cost: 0, method: 'AVERAGE' },
    { name: 'Susu', sku: 'S1', quantity: 10, total_cost: 180000, method: 'FIFO' },
  ]
  const assets = [
    { id: 'a1', name: 'Mesin', code: 'AS-1', category: 'ASSET', cost: 1000000, accumulated: 250000, posted_months: 6, life_months: 24, method: 'SL' },
    { id: 'a2', name: 'Laptop', code: 'AS-2', category: 'ASSET', cost: 500000, accumulated: 500000, posted_months: 24, life_months: 24, method: 'SL' },
  ]
  const inv = summarizeInventory(items, assets)
  assert.equal(inv.itemCount, 2)
  assert.equal(inv.value, 180000)
  assert.equal(inv.outCount, 1)
  assert.equal(inv.assetCost, 1500000)
  assert.equal(inv.assetNetBook, 750000)
  assert.equal(inv.fullyDepreciated, 1)
  assert.equal(inv.assetList[0].pct, 25)
  assert.equal(inv.assetList[1].pct, 100)
})

test('gaji: tren enam bulan dan jumlah yang dibayar pada bulan terakhir', () => {
  const employees = [{ id: 'e1', is_active: true }, { id: 'e2', is_active: false }]
  const payroll = [
    { month: '2026-10', employee_id: 'e1', net_pay: 3000000, pph: 50000, name: 'Ani' },
    { month: '2026-11', employee_id: 'e1', net_pay: 3100000, pph: 60000, name: 'Ani' },
    { month: '2026-11', employee_id: 'e2', net_pay: 2000000, pph: 0, name: 'Budi' },
  ]
  const pay = summarizePayroll({ employees, payroll })
  assert.equal(pay.employeeCount, 2)
  assert.equal(pay.activeCount, 1)
  assert.equal(pay.latestMonth, '2026-11')
  assert.equal(pay.latestNet, 5100000)
  assert.equal(pay.latestPaid, 2)
  assert.equal(pay.series.length, 2)
  assert.equal(pay.yearNet, 8100000)
})

test('UMKM: omzet tahun berjalan dan persentase dari batas', () => {
  const history = [
    { month: '2026-01', turnover: 1_000_000_000, tax: 5_000_000 },
    { month: '2026-02', turnover: 3_640_000_000, tax: 18_200_000 },
    { month: '2025-12', turnover: 900_000_000, tax: 4_500_000 },
  ]
  const umkm = summarizeUmkm(history)
  assert.equal(umkm.year, '2026')
  assert.equal(umkm.turnover, 4_640_000_000)
  assert.equal(umkm.limit, UMKM_LIMIT)
  assert.equal(umkm.usagePct, 96.7)
  assert.equal(umkm.series.length, 3)
})

test('anggaran: akun yang melewati target dan rasio', () => {
  const budget = summarizeBudget({
    rows: [
      { name: 'Gaji', code: '5-2000', budget: 1000000, actual: 1200000 },
      { name: 'Listrik', code: '5-3000', budget: 500000, actual: 300000 },
      { name: 'Tanpa target', code: '5-4000', budget: 0, actual: 50000 },
    ],
    ratios: { debt_to_assets: 42.5, net_margin: 18.2, return_on_assets: 6.1 },
  })
  assert.equal(budget.overCount, 1)
  assert.equal(budget.budget, 1500000)
  assert.equal(budget.actual, 1550000)
  assert.equal(budget.items[0].label, 'Gaji')
  assert.equal(budget.ratios.debtToAssets, 42.5)
})

test('bank: rekonsiliasi terbaru dan kas kecil terbaru', () => {
  const bank = summarizeBank({
    reconciliations: [
      { as_of: '2026-10-31', statement_balance: 1000, book_balance: 1000, cleared_balance: 1000 },
      { as_of: '2026-11-30', statement_balance: 2500000, book_balance: 2400000, cleared_balance: 2400000 },
    ],
    events: [{ date: '2026-11-02', kind: 'OUT', description: 'Beli ATK' }],
  })
  assert.equal(bank.reconciliationCount, 2)
  assert.equal(bank.latest.asOf, '2026-11-30')
  assert.equal(bank.latest.difference, 100000)
  assert.equal(bank.pettyCount, 1)
})

test('kalender: 84 hari dan hitungan jurnal per hari', () => {
  const cal = summarizeCalendar(journals, TODAY)
  assert.equal(cal.cells.length, 84)
  assert.equal(cal.cells[cal.cells.length - 1].date, '2026-11-30')
  const nov3 = cal.cells.find(c => c.date === '2026-11-03')
  assert.equal(nov3.count, 1)
  assert.equal(cal.busiest, 1)
  assert.equal(cal.activeDays, 3)
})

test('kategori: jurnal dikelompokkan menurut jenis akun', () => {
  const cats = summarizeCategories(journals)
  const find = label => cats.find(c => c.label === label)?.value ?? 0
  assert.equal(find('Aset'), 920000) // 500000 + 120000 + 300000
  assert.equal(find('Pendapatan'), 500000 + 300000)
  assert.equal(find('Beban'), 120000)
})

test('riwayat: gabungan kejadian terbaru dulu, dibatasi periode', () => {
  const events = buildTimeline({
    journals,
    sales: [{ id: 's1', number: 'P-1', total: 50000, status: 'COMPLETED', created_at: '2026-11-10T10:00:00' }],
    shifts: [{ id: 'h1', cashier_label: 'Ani', closed_at: '2026-11-12T21:00:00', difference: -5000 }],
    payroll: [{ month: '2026-11', name: 'Ani', net_pay: 3000000 }],
    petty: [{ date: '2026-11-02', description: 'ATK' }],
  }, '2026-11')
  assert.ok(events.every(e => e.at.startsWith('2026-11')))
  assert.equal(events[0].kind, 'Jurnal') // jurnal 20 Nov lebih baru daripada shift 12 Nov
  assert.ok(events.some(e => e.kind === 'Shift ditutup' && e.amount === -5000))
  assert.ok(events.some(e => e.kind === 'Gaji' && e.when === 'Nov'))
  assert.ok(events.every(e => typeof e.when === 'string' && e.when.length > 0))
})

test('umur piutang: belum jatuh tempo, 1-30, 31-60, dan lebih dari 60 hari', () => {
  const items = [
    { outstanding: 100, due_date: '2026-12-05' },
    { outstanding: 200, due_date: '2026-11-20' },
    { outstanding: 300, due_date: '2026-10-15' },
    { outstanding: 400, due_date: '2026-08-01' },
    { outstanding: 0, due_date: '2026-08-01' },
  ]
  const buckets = agingBuckets(items, '2026-11-30')
  assert.deepEqual(buckets.map(b => b.value), [100, 200, 300, 400])
  assert.deepEqual(buckets.map(b => b.count), [1, 1, 1, 1])
})

test('piutang dari catatan lokal bila backend tidak terhubung', () => {
  const records = {
    receivable: [{ amount: 150000, due: '2026-11-01', paid: false }, { amount: 90000, due: '2026-12-01', paid: true }],
    payable: [{ amount: 70000, due: '2026-11-29', paid: false }],
  }
  const result = receivablesFromSources({ openItems: null, records }, '2026-11-30')
  assert.equal(result.linked, false)
  assert.equal(result.ar.total, 150000)
  assert.equal(result.ar.count, 1)
  assert.equal(result.ap.total, 70000)
  assert.equal(result.ap.buckets[0].value, 0) // jatuh tempo 29 Nov, sudah lewat 1 hari
  assert.equal(result.ap.buckets[1].value, 70000)
})

test('perhatian: diurutkan dan hanya muncul bila ada datanya', () => {
  const alerts = buildAlerts({
    ar: { buckets: [{ count: 0 }, { count: 2 }, { count: 0 }, { count: 0 }] },
    ap: { buckets: [{ count: 0 }, { count: 0 }, { count: 0 }, { count: 0 }] },
    shop: { outOfStock: [{ name: 'Teh' }], lowStock: [], shifts: { shortage: 1 } },
    inventory: { outCount: 0 },
    budget: { overCount: 0 },
    umkm: { year: '2026', usagePct: 96.7 },
    bank: { latest: { difference: 0 } },
    trash: { count: 0 },
    reminder: { enabled: false },
  })
  const ids = alerts.map(a => a.id)
  assert.deepEqual(ids, ['ar-overdue', 'shop-out', 'shift-short', 'umkm-limit', 'reminder-off'])
  assert.equal(alerts[0].tone, 'danger')
  assert.equal(alerts.find(a => a.id === 'umkm-limit').tone, 'warning')
  assert.ok(alerts.every(a => typeof a.to === 'string' && a.to.startsWith('/')))
})

test('perhatian kosong bila tidak ada masalah', () => {
  assert.deepEqual(buildAlerts({ ar: { buckets: [{ count: 0 }, { count: 0 }, { count: 0 }, { count: 0 }] }, ap: null, shop: {}, inventory: {}, budget: {}, umkm: null, bank: null, trash: { count: 0 }, reminder: { enabled: true } }), [])
})

test('biaya produksi: rata-rata margin dari produk yang punya bahan', () => {
  const costing = summarizeCosting({
    ingredients: [{ id: 'b1', name: 'Gula', unit: 'kg', price: 16000 }],
    products: [{ id: 'p1', name: 'Es teh', yield: 1, lines: [{ ingredientId: 'b1', qty: 250, unit: 'g' }], mode: 'nominal', value: 2000, roundTo: 100 }],
  })
  assert.equal(costing.productCount, 1)
  assert.equal(costing.ingredientCount, 1)
  assert.equal(costing.items.length, 1)
  assert.equal(typeof costing.items[0].marginPct, 'number')
  assert.equal(costing.items[0].hpp, 4000)
  assert.equal(costing.items[0].price, 6000)
})

test('tampilan lengkap tetap bisa dibangun tanpa data sama sekali', async () => {
  const loaded = await loadStatisticsSources(fakeApi({ listJournals: async () => [], listAccounts: async () => [] }), { period: 'all', today: TODAY, isReal: false })
  const view = buildStatisticsView(loaded, { today: TODAY })
  assert.equal(view.hasJournals, false)
  assert.equal(view.timeline.length, 0)
  assert.equal(view.alerts.length, 0)
  assert.equal(view.calendar.busiest, 0)
})

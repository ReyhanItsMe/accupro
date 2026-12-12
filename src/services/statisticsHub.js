/**
 * Statistik terpadu: mengumpulkan ringkasan dari semua fitur yang menampilkan data.
 * Setiap sumber dimuat sendiri-sendiri, jadi satu sumber yang gagal tidak menjatuhkan bagian lain.
 * Modul ini murni logika (tanpa React) supaya bisa diuji langsung di Node.
 * Bentuk data mengikuti pemakaian di tiap halaman; field yang belum pasti dibaca dengan fallback.
 */
import { accountType, monthShortLabel, monthBounds } from '../utils/reporting.js'
import { buildStatistics, readAdminRecords } from './statisticsService.js'
import { lowStockProducts } from './stockAlerts.js'
import { summarize } from '../utils/costing.js'
import { METHOD_LABEL, formatTime } from '../pages/shop/shopUtils.js'

export const STOCK_THRESHOLD = 5
export const UMKM_LIMIT = 4_800_000_000 // batas omzet tahunan PP 55/2022, sama dengan Bantuan
export const DUE_SOON_DAYS = 7

/** Sumber yang butuh aplikasi (backend). Dalam mode uji, sumber ini ditandai "unavailable". */
export const BACKEND_SOURCE_KEYS = [
  'shopReport', 'shopSales', 'shopShifts', 'shopProducts', 'shopCustomers',
  'openItems', 'inventory', 'assets', 'employees', 'payroll', 'umkm',
  'budget', 'equity', 'bank', 'trash', 'storage', 'costing',
]

const num = value => (Number.isFinite(Number(value)) ? Number(value) : 0)
const text = value => (typeof value === 'string' ? value : '')
const pad = value => String(value).padStart(2, '0')
export const isoDay = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

/** Rentang tanggal untuk sumber yang menerima from/to. "all" dibatasi sejak 2000 sampai hari ini. */
export function periodRange(period, today = new Date()) {
  if (period === 'all') return { from: '2000-01-01', to: isoDay(today) }
  const bounds = monthBounds(period)
  return { from: bounds.start, to: bounds.end }
}

export function inPeriod(iso, period) {
  if (period === 'all') return true
  return text(iso).slice(0, 7) === period
}

function daysBetween(fromIso, toIso) {
  const a = Date.parse(`${text(fromIso).slice(0, 10)}T00:00:00`)
  const b = Date.parse(`${text(toIso).slice(0, 10)}T00:00:00`)
  if (Number.isNaN(a) || Number.isNaN(b)) return null
  return Math.round((b - a) / 86_400_000)
}

/* ------------------------------------------------------------------ */
/* Pemuatan sumber                                                     */
/* ------------------------------------------------------------------ */

/**
 * api: { listJournals, listAccounts, readAdminRecords, getReminderSettings, loadCosting, call(name, args) }
 * Mengembalikan { sources: { key: { status: 'ok'|'error'|'unavailable', data, error } }, period, from, to, month }.
 */
export async function loadStatisticsSources(api, { period = 'all', today = new Date(), isReal = false } = {}) {
  const { from, to } = periodRange(period, today)
  const month = period === 'all' ? isoDay(today).slice(0, 7) : period
  const asOf = isoDay(today)
  const loaders = {
    journals: () => api.listJournals(),
    accounts: () => api.listAccounts(),
    records: async () => api.readAdminRecords(),
    reminder: () => api.getReminderSettings(),
    shopReport: () => api.call('get_shop_report', { from, to }),
    shopSales: () => api.call('get_shop_sales', { limit: 50 }),
    shopShifts: () => api.call('get_shop_shift_history', { limit: 50 }),
    shopProducts: () => api.call('get_shop_products'),
    shopCustomers: () => api.call('get_shop_customers'),
    openItems: async () => {
      const [ar, ap] = await Promise.all([
        api.call('get_open_items', { kind: 'AR', as_of: asOf }),
        api.call('get_open_items', { kind: 'AP', as_of: asOf }),
      ])
      return { AR: ar?.items ?? [], AP: ap?.items ?? [] }
    },
    inventory: () => api.call('get_inventory_items'),
    assets: () => api.call('get_fixed_assets'),
    employees: () => api.call('get_employees'),
    payroll: () => api.call('get_payroll_history'),
    umkm: () => api.call('get_umkm_history'),
    budget: async () => {
      const [rows, ratios] = await Promise.all([api.call('get_budgets', { month }), api.call('get_ratios', { month })])
      return { rows: Array.isArray(rows) ? rows : [], ratios: ratios ?? null }
    },
    equity: () => api.call('get_equity_statement', { start_date: from, end_date: to }),
    bank: async () => {
      const [reconciliations, events] = await Promise.all([api.call('get_bank_reconciliations'), api.call('get_petty_cash_events')])
      return { reconciliations: Array.isArray(reconciliations) ? reconciliations : [], events: Array.isArray(events) ? events : [] }
    },
    trash: () => api.call('get_trash'),
    storage: () => api.call('get_storage_info'),
    costing: () => api.loadCosting(),
  }
  const sources = {}
  await Promise.all(Object.keys(loaders).map(async key => {
    if (!isReal && BACKEND_SOURCE_KEYS.includes(key)) {
      sources[key] = { status: 'unavailable', data: null, error: null }
      return
    }
    try {
      sources[key] = { status: 'ok', data: await loaders[key](), error: null }
    } catch (error) {
      sources[key] = { status: 'error', data: null, error }
    }
  }))
  return { sources, period, from, to, month }
}

/* ------------------------------------------------------------------ */
/* Perangkum per fitur (murni)                                         */
/* ------------------------------------------------------------------ */

export function summarizeShop({ report, sales = [], shifts = [], products = [], customers = [] }, period = 'all') {
  const salesInPeriod = sales.filter(sale => sale && inPeriod(sale.created_at, period))
  const lines = salesInPeriod.filter(sale => sale.status !== 'VOID').flatMap(sale => sale.lines ?? [])
  const counts = new Map()
  for (const line of lines) {
    const name = text(line.product_name) || 'Produk'
    counts.set(name, (counts.get(name) ?? 0) + num(line.quantity))
  }
  const closed = shifts.filter(shift => shift && shift.closed_at && inPeriod(shift.closed_at, period))
  const diffs = closed.map(shift => num(shift.difference))
  const tracked = products.filter(product => product && product.tracks_stock && !product.stock_in_trash)
  return {
    hasReport: Boolean(report),
    salesCount: num(report?.sales_count),
    voidCount: num(report?.void_count),
    returnCount: num(report?.return_count),
    gross: num(report?.gross_sales),
    discount: num(report?.discount),
    tax: num(report?.tax),
    revenue: num(report?.revenue),
    cogs: num(report?.cogs),
    grossProfit: num(report?.gross_profit),
    creditSales: num(report?.credit_sales),
    paymentMix: (report?.payments ?? [])
      .map(p => ({ label: METHOD_LABEL[p.method] ?? p.method, value: num(p.amount) }))
      .filter(p => p.value > 0),
    refundTotal: (report?.refunds ?? []).reduce((sum, p) => sum + num(p.amount), 0),
    topProducts: [...counts.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6),
    recentSales: sales.slice(0, 8).map(sale => ({
      id: sale.id,
      number: sale.number ?? '-',
      total: num(sale.total),
      status: sale.status,
      at: sale.created_at,
    })),
    shifts: {
      closedCount: closed.length,
      net: diffs.reduce((sum, value) => sum + value, 0),
      shortage: diffs.filter(value => value < 0).length,
      over: diffs.filter(value => value > 0).length,
      series: closed.slice(0, 10).reverse().map(shift => ({
        label: text(shift.closed_at).slice(5, 10) || '-',
        difference: num(shift.difference),
      })),
    },
    lowStock: lowStockProducts(products, STOCK_THRESHOLD).map(p => ({ name: p.name, stock: num(p.stock) })),
    outOfStock: tracked.filter(p => num(p.stock) <= 0).map(p => ({ name: p.name })),
    trackedCount: tracked.length,
    productCount: products.filter(p => p && !p.stock_in_trash).length,
    customerCount: customers.length,
    activeCustomers: customers.filter(c => c && c.is_active !== false).length,
  }
}

export function summarizeInventory(items = [], assets = []) {
  const list = Array.isArray(items) ? items.filter(Boolean) : []
  const assetList = Array.isArray(assets) ? assets.filter(Boolean) : []
  const byMethod = new Map()
  for (const item of list) {
    const method = text(item.method) || 'Lainnya'
    byMethod.set(method, (byMethod.get(method) ?? 0) + 1)
  }
  const cost = assetList.reduce((sum, a) => sum + num(a.cost), 0)
  const accumulated = assetList.reduce((sum, a) => sum + num(a.accumulated), 0)
  const byCategory = new Map()
  for (const asset of assetList) {
    const key = text(asset.category) || 'Lainnya'
    byCategory.set(key, (byCategory.get(key) ?? 0) + num(asset.cost))
  }
  return {
    itemCount: list.length,
    value: list.reduce((sum, item) => sum + num(item.total_cost), 0),
    outCount: list.filter(item => num(item.quantity) <= 0).length,
    topItems: [...list]
      .sort((a, b) => num(b.total_cost) - num(a.total_cost))
      .slice(0, 6)
      .map(item => ({ label: text(item.name) || '-', sku: text(item.sku), quantity: num(item.quantity), value: num(item.total_cost) })),
    methods: [...byMethod.entries()].map(([label, value]) => ({ label, value })),
    assetCount: assetList.length,
    assetCost: cost,
    assetAccumulated: accumulated,
    assetNetBook: cost - accumulated,
    fullyDepreciated: assetList.filter(a => a.life_months && num(a.posted_months) >= num(a.life_months)).length,
    assetList: [...assetList]
      .sort((a, b) => num(b.cost) - num(a.cost))
      .slice(0, 8)
      .map(a => {
        const cost = num(a.cost)
        const pct = cost > 0 ? Math.min(100, Math.round((num(a.accumulated) / cost) * 100)) : 0
        return { id: a.id, name: text(a.name) || '-', code: text(a.code), cost, pct, method: text(a.method) }
      }),
    assetCategories: [...byCategory.entries()].map(([label, value]) => ({ label, value })),
  }
}

export function summarizePayroll({ employees = [], payroll = [] } = {}, period = 'all') {
  const emp = Array.isArray(employees) ? employees.filter(Boolean) : []
  const rows = (Array.isArray(payroll) ? payroll : []).filter(row => row && inPeriod(row.month, period))
  const byMonth = new Map()
  for (const row of rows) {
    const key = text(row.month).slice(0, 7)
    if (!key) continue
    const current = byMonth.get(key) ?? { net: 0, pph: 0, people: new Set() }
    current.net += num(row.net_pay)
    current.pph += num(row.pph)
    if (row.employee_id) current.people.add(row.employee_id)
    byMonth.set(key, current)
  }
  const months = [...byMonth.keys()].sort()
  const series = months.slice(-6).map(key => ({
    label: monthShortLabel(key),
    net: byMonth.get(key).net,
    pph: byMonth.get(key).pph,
  }))
  const latest = months.length ? byMonth.get(months[months.length - 1]) : null
  const latestYear = months.length ? months[months.length - 1].slice(0, 4) : null
  return {
    employeeCount: emp.length,
    activeCount: emp.filter(e => e.is_active !== false).length,
    series,
    latestMonth: months.length ? months[months.length - 1] : null,
    latestNet: latest?.net ?? 0,
    latestPph: latest?.pph ?? 0,
    latestPaid: latest ? latest.people.size : 0,
    yearNet: latestYear ? months.filter(m => m.startsWith(latestYear)).reduce((sum, m) => sum + byMonth.get(m).net, 0) : 0,
  }
}

export function summarizeUmkm(history = [], limit = UMKM_LIMIT) {
  const rows = (Array.isArray(history) ? history : []).filter(row => row && text(row.month))
  const sorted = [...rows].sort((a, b) => a.month.localeCompare(b.month))
  const year = sorted.length ? sorted[sorted.length - 1].month.slice(0, 4) : null
  const yearRows = year ? sorted.filter(row => row.month.startsWith(year)) : []
  const turnover = yearRows.reduce((sum, row) => sum + num(row.turnover), 0)
  return {
    year,
    turnover,
    tax: yearRows.reduce((sum, row) => sum + num(row.tax ?? row.pph), 0),
    limit,
    usagePct: limit > 0 ? Math.round((turnover / limit) * 1000) / 10 : 0,
    series: sorted.slice(-12).map(row => ({ label: monthShortLabel(row.month.slice(0, 7)), turnover: num(row.turnover), tax: num(row.tax ?? row.pph) })),
  }
}

export function summarizeBudget({ rows = [], ratios = null } = {}) {
  const list = Array.isArray(rows) ? rows.filter(Boolean) : []
  const budget = list.reduce((sum, r) => sum + num(r.budget), 0)
  const actual = list.reduce((sum, r) => sum + num(r.actual), 0)
  return {
    count: list.length,
    budget,
    actual,
    overCount: list.filter(r => num(r.budget) > 0 && num(r.actual) > num(r.budget)).length,
    items: [...list]
      .sort((a, b) => Math.abs(num(b.actual) - num(b.budget)) - Math.abs(num(a.actual) - num(a.budget)))
      .slice(0, 8)
      .map(r => ({ label: text(r.name) || text(r.code) || '-', budget: num(r.budget), actual: num(r.actual) })),
    ratios: ratios ? {
      debtToAssets: num(ratios.debt_to_assets),
      netMargin: num(ratios.net_margin),
      returnOnAssets: num(ratios.return_on_assets),
    } : null,
  }
}

export function summarizeBank({ reconciliations = [], events = [] } = {}) {
  const recs = (Array.isArray(reconciliations) ? reconciliations : []).filter(Boolean)
  const latest = [...recs].sort((a, b) => text(b.as_of).localeCompare(text(a.as_of)))[0] ?? null
  const evs = (Array.isArray(events) ? events : []).filter(Boolean)
  return {
    reconciliationCount: recs.length,
    latest: latest ? {
      asOf: text(latest.as_of),
      statement: num(latest.statement_balance),
      book: num(latest.book_balance),
      cleared: num(latest.cleared_balance),
      difference: num(latest.statement_balance) - num(latest.cleared_balance),
    } : null,
    pettyCount: evs.length,
    recentEvents: [...evs]
      .sort((a, b) => text(b.date).localeCompare(text(a.date)))
      .slice(0, 6)
      .map(e => ({ date: text(e.date), kind: text(e.kind), description: text(e.description) })),
  }
}

export function summarizeTrash(trash) {
  const items = Array.isArray(trash?.items) ? trash.items.filter(Boolean) : []
  const purges = items.map(item => text(item.purge_at)).filter(Boolean).sort()
  return {
    count: items.length,
    retentionDays: num(trash?.retention_days),
    nextPurge: purges[0] ?? null,
  }
}

export function summarizeStorage(info) {
  return {
    bytes: num(info?.db_size_bytes),
    backupCount: Array.isArray(info?.backups) ? info.backups.length : 0,
  }
}

export function summarizeCosting(costing) {
  const ingredients = Array.isArray(costing?.ingredients) ? costing.ingredients : []
  const products = Array.isArray(costing?.products) ? costing.products : []
  const byId = Object.fromEntries(ingredients.filter(Boolean).map(i => [i.id, i]))
  const rows = products.map(product => {
    try {
      const s = summarize(product, byId)
      return { label: text(product.name) || '-', hpp: s.hpp, price: s.price, marginPct: s.marginPct }
    } catch {
      return null
    }
  }).filter(Boolean)
  const margins = rows.map(r => r.marginPct).filter(Number.isFinite)
  return {
    ingredientCount: ingredients.length,
    productCount: products.length,
    avgMargin: margins.length ? Math.round((margins.reduce((a, b) => a + b, 0) / margins.length) * 10) / 10 : null,
    items: rows.slice(0, 8),
  }
}

export function summarizeEquity(data) {
  const moves = Array.isArray(data?.movements) ? data.movements.filter(Boolean) : []
  return {
    count: moves.length,
    total: moves.reduce((sum, m) => sum + num(m.amount), 0),
    recent: moves.slice(0, 5).map(m => ({ date: text(m.date), description: text(m.description), amount: num(m.amount) })),
  }
}

/** Tiap item: { date, count } untuk 12 minggu terakhir (84 hari), dimulai dari hari tertua. */
export function summarizeCalendar(journals = [], today = new Date(), days = 84) {
  const counts = new Map()
  for (const journal of journals) {
    const key = text(journal?.date).slice(0, 10)
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const cells = []
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)
    const date = isoDay(d)
    cells.push({ date, count: counts.get(date) ?? 0 })
  }
  return { cells, activeDays: cells.filter(c => c.count > 0).length, busiest: Math.max(0, ...cells.map(c => c.count)) }
}

/** Jurnal per jenis akun (berdasarkan baris jurnal), untuk donut kategori. */
export function summarizeCategories(journals = []) {
  const byType = new Map()
  for (const journal of journals) {
    for (const line of journal?.lines ?? []) {
      const type = accountType(text(line.accountCode))
      const amount = Math.abs(num(line.debit)) + Math.abs(num(line.credit))
      byType.set(type, (byType.get(type) ?? 0) + amount)
    }
  }
  return [...byType.entries()].map(([label, value]) => ({ label, value })).filter(item => item.value > 0)
}

/** Kejadian gabungan untuk riwayat. Urut dari yang terbaru, dibatasi limit. */
export function buildTimeline({ journals = [], sales = [], shifts = [], payroll = [], petty = [] } = {}, period = 'all', limit = 14) {
  const events = []
  for (const j of journals) {
    if (!j || !inPeriod(j.date, period)) continue
    const amount = (j.lines ?? []).reduce((sum, line) => sum + num(line.debit), 0)
    events.push({ at: text(j.date), kind: 'Jurnal', title: text(j.description) || 'Jurnal', amount, tone: 'blue' })
  }
  for (const s of sales) {
    if (!s || !inPeriod(s.created_at, period)) continue
    events.push({
      at: text(s.created_at), kind: 'Kasir', title: s.number ?? 'Penjualan', amount: num(s.total),
      tone: s.status === 'VOID' ? 'rose' : 'emerald',
    })
  }
  for (const s of shifts) {
    if (!s || !s.closed_at || !inPeriod(s.closed_at, period)) continue
    events.push({
      at: text(s.closed_at), kind: 'Shift ditutup', title: text(s.cashier_label) || 'Shift',
      amount: num(s.difference), tone: num(s.difference) < 0 ? 'rose' : 'violet',
    })
  }
  for (const row of payroll) {
    if (!row || !inPeriod(row.month, period)) continue
    events.push({ at: `${text(row.month).slice(0, 7)}-01`, kind: 'Gaji', title: text(row.name) || 'Karyawan', amount: num(row.net_pay), tone: 'amber' })
  }
  for (const e of petty) {
    if (!e || !inPeriod(e.date, period)) continue
    events.push({ at: text(e.date), kind: 'Kas kecil', title: text(e.description) || 'Kas kecil', amount: 0, tone: 'slate' })
  }
  return events
    .filter(e => e.at)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit)
    .map(e => ({ ...e, when: e.kind === 'Gaji' ? monthShortLabel(e.at.slice(0, 7)) : (e.at.length > 10 ? formatTime(e.at) : e.at) || e.at.slice(0, 10) }))
}

/** Umur piutang/utang: belum jatuh tempo, 1-30, 31-60, lebih dari 60 hari. */
export function agingBuckets(items = [], asOf) {
  const buckets = [
    { label: 'Belum jatuh tempo', value: 0, count: 0 },
    { label: '1–30 hari', value: 0, count: 0 },
    { label: '31–60 hari', value: 0, count: 0 },
    { label: '> 60 hari', value: 0, count: 0 },
  ]
  for (const item of items) {
    if (!item || !(num(item.outstanding) > 0)) continue
    const days = daysBetween(item.due_date, asOf)
    let index = 3
    if (days === null || days <= 0) index = 0
    else if (days <= 30) index = 1
    else if (days <= 60) index = 2
    buckets[index].value += num(item.outstanding)
    buckets[index].count += 1
  }
  return buckets
}

/** Piutang/utang dari daftar terbuka backend, atau dari catatan lokal bila backend tidak terhubung. */
export function receivablesFromSources({ openItems, records }, asOf) {
  const linked = Boolean(openItems && typeof openItems === 'object')
  const rec = Array.isArray(records?.receivable) ? records.receivable : []
  const pay = Array.isArray(records?.payable) ? records.payable : []
  const fromRecords = (list, kind) => list.filter(i => i && !i.paid).map(i => ({
    outstanding: num(i.amount), due_date: text(i.due), kind,
  }))
  const ar = linked ? (openItems.AR ?? []).filter(i => i && num(i.outstanding) > 0) : fromRecords(rec, 'AR')
  const ap = linked ? (openItems.AP ?? []).filter(i => i && num(i.outstanding) > 0) : fromRecords(pay, 'AP')
  return {
    linked,
    ar: { total: ar.reduce((s, i) => s + num(i.outstanding), 0), count: ar.length, buckets: agingBuckets(ar, asOf) },
    ap: { total: ap.reduce((s, i) => s + num(i.outstanding), 0), count: ap.length, buckets: agingBuckets(ap, asOf) },
  }
}

/* ------------------------------------------------------------------ */
/* Perhatian                                                           */
/* ------------------------------------------------------------------ */

/**
 * Daftar hal yang perlu ditindaklanjuti, urut dari yang paling mendesak.
 * tone: 'danger' | 'warning' | 'info'. to: halaman tujuan.
 */
export function buildAlerts(ctx) {
  const alerts = []
  const { ar, ap, shop, inventory, budget, umkm, bank, trash, reminder } = ctx
  if (ar?.buckets?.[1] && (ar.buckets[1].count + ar.buckets[2].count + ar.buckets[3].count) > 0) {
    const n = ar.buckets[1].count + ar.buckets[2].count + ar.buckets[3].count
    alerts.push({ id: 'ar-overdue', tone: 'danger', title: `${n} piutang lewat jatuh tempo`, detail: 'Tagih pelanggan yang sudah melewati tanggal jatuh tempo.', to: '/invoice' })
  }
  if (ap && (ap.buckets[1].count + ap.buckets[2].count + ap.buckets[3].count) > 0) {
    const n = ap.buckets[1].count + ap.buckets[2].count + ap.buckets[3].count
    alerts.push({ id: 'ap-overdue', tone: 'danger', title: `${n} utang lewat jatuh tempo`, detail: 'Segera bayar atau atur ulang jadwal pembayaran.', to: '/bills' })
  }
  if (shop?.outOfStock?.length) {
    alerts.push({ id: 'shop-out', tone: 'danger', title: `${shop.outOfStock.length} produk habis`, detail: 'Produk tidak bisa dijual sampai stok diisi ulang.', to: '/shop/produk' })
  }
  if (shop?.lowStock?.length) {
    alerts.push({ id: 'shop-low', tone: 'warning', title: `${shop.lowStock.length} produk stoknya menipis`, detail: `Stok di bawah atau sama dengan ${STOCK_THRESHOLD}.`, to: '/shop/produk' })
  }
  if (shop?.shifts?.shortage > 0) {
    alerts.push({ id: 'shift-short', tone: 'warning', title: `${shop.shifts.shortage} shift kas kurang`, detail: 'Periksa selisih kas di riwayat shift.', to: '/shop/riwayat' })
  }
  if (inventory?.outCount > 0) {
    alerts.push({ id: 'inv-out', tone: 'warning', title: `${inventory.outCount} barang persediaan habis`, detail: 'Catat pembelian atau penyesuaian stok.', to: '/inventory' })
  }
  if (budget?.overCount > 0) {
    alerts.push({ id: 'budget-over', tone: 'warning', title: `${budget.overCount} akun melewati anggaran`, detail: 'Realisasi sudah di atas target bulan ini.', to: '/reports/budget' })
  }
  if (umkm && umkm.usagePct >= 80) {
    alerts.push({
      id: 'umkm-limit',
      tone: umkm.usagePct >= 100 ? 'danger' : 'warning',
      title: `Omzet ${umkm.year} sudah ${umkm.usagePct}% dari batas`,
      detail: 'Batas omzet tahunan untuk pajak final 0,5%. Periksa kembali sebelum melampaui batas.',
      to: '/tax',
    })
  }
  if (bank?.latest && Math.abs(bank.latest.difference) > 0) {
    alerts.push({ id: 'bank-diff', tone: 'warning', title: 'Rekonsiliasi bank belum seimbang', detail: 'Ada selisih antara saldo koran dan saldo yang sudah dicocokkan.', to: '/banking' })
  }
  if (trash?.count > 0) {
    alerts.push({ id: 'trash', tone: 'info', title: `${trash.count} item di tempat sampah`, detail: trash.nextPurge ? `Akan dihapus permanen mulai ${trash.nextPurge.slice(0, 10)}.` : 'Pulihkan atau hapus permanen bila tidak diperlukan.', to: '/settings/trash' })
  }
  if (reminder && reminder.enabled === false) {
    alerts.push({ id: 'reminder-off', tone: 'info', title: 'Pengingat lokal dimatikan', detail: 'Jatuh tempo dan stok menipis tidak akan diingatkan.', to: '/notifications' })
  }
  return alerts
}

/* ------------------------------------------------------------------ */
/* Status bagian                                                       */
/* ------------------------------------------------------------------ */

/** ok | error | unavailable | partial. Bagian dianggap error hanya bila semua sumbernya error. */
export function sectionStatus(sources, keys) {
  const states = keys.map(k => sources[k]?.status ?? 'unavailable')
  if (states.every(s => s === 'unavailable')) return 'unavailable'
  if (states.every(s => s === 'error')) return 'error'
  const failed = keys.filter(k => sources[k]?.status === 'error')
  return failed.length ? 'partial' : 'ok'
}

export function firstError(sources, keys) {
  const key = keys.find(k => sources[k]?.status === 'error')
  return key ? sources[key].error : null
}

export const SECTION_SOURCES = {
  finance: ['journals', 'accounts'],
  shop: ['shopReport', 'shopSales', 'shopShifts', 'shopProducts', 'shopCustomers'],
  stock: ['inventory', 'assets'],
  payroll: ['employees', 'payroll', 'umkm'],
  receivables: ['openItems', 'records', 'bank'],
  budget: ['budget'],
  activity: ['journals', 'shopSales', 'shopShifts', 'payroll', 'bank'],
  categories: ['journals', 'accounts', 'costing'],
  system: ['trash', 'storage', 'reminder', 'equity'],
}

/* ------------------------------------------------------------------ */
/* Tampilan lengkap                                                    */
/* ------------------------------------------------------------------ */

export function buildStatisticsView(loaded, { today = new Date() } = {}) {
  const { sources, period } = loaded
  const val = key => (sources[key]?.status === 'ok' ? sources[key].data : null)
  const journals = val('journals') ?? []
  const accounts = val('accounts') ?? []
  const asOf = isoDay(today)
  const openItems = val('openItems')
  const records = val('records') ?? readEmptyRecords()
  const linkedActive = Boolean(openItems)
  const periodJournals = journals.filter(j => inPeriod(j.date, period))
  const core = buildStatistics(journals, linkedActive ? {} : records, today, periodJournals, openItems)
  const receivables = receivablesFromSources({ openItems, records: linkedActive ? null : records }, asOf)

  const shop = summarizeShop({
    report: val('shopReport'),
    sales: val('shopSales') ?? [],
    shifts: val('shopShifts') ?? [],
    products: val('shopProducts') ?? [],
    customers: val('shopCustomers') ?? [],
  }, period)
  const inventory = summarizeInventory(val('inventory') ?? [], val('assets') ?? [])
  const payroll = summarizePayroll({ employees: val('employees') ?? [], payroll: val('payroll') ?? [] }, period)
  const umkm = val('umkm') ? summarizeUmkm(val('umkm')) : null
  const budgetData = val('budget')
  const budget = budgetData ? summarizeBudget(budgetData) : null
  const bank = val('bank') ? summarizeBank(val('bank')) : null
  const trash = val('trash') ? summarizeTrash(val('trash')) : null
  const storage = val('storage') ? summarizeStorage(val('storage')) : null
  const reminder = val('reminder')
  const costing = val('costing') ? summarizeCosting(val('costing')) : null
  const equity = val('equity') ? summarizeEquity(val('equity')) : null
  const calendar = summarizeCalendar(journals, today)
  const categories = summarizeCategories(periodJournals)
  const timeline = buildTimeline({
    journals: periodJournals,
    sales: val('shopSales') ?? [],
    shifts: val('shopShifts') ?? [],
    payroll: val('payroll') ?? [],
    petty: val('bank')?.events ?? [],
  }, period)

  const alerts = buildAlerts({ ar: receivables.ar.buckets ? { buckets: receivables.ar.buckets } : null, ap: receivables.ap.buckets ? { buckets: receivables.ap.buckets } : null, shop, inventory, budget, umkm, bank, trash, reminder })

  const status = Object.fromEntries(Object.entries(SECTION_SOURCES).map(([key, keys]) => [key, {
    status: sectionStatus(sources, keys),
    error: firstError(sources, keys),
    failed: keys.filter(k => sources[k]?.status === 'error'),
    unavailable: keys.filter(k => sources[k]?.status === 'unavailable'),
  }]))

  return {
    period,
    month: loaded.month,
    core,
    shop,
    inventory,
    payroll,
    umkm,
    budget,
    bank,
    trash,
    storage,
    reminder,
    costing,
    equity,
    calendar,
    categories,
    timeline,
    receivables,
    alerts,
    status,
    journalCount: journals.length,
    accountCount: accounts.length,
    hasJournals: journals.length > 0,
    linked: linkedActive,
  }
}

function readEmptyRecords() {
  try { return readAdminRecords() } catch { return { invoice: [], bills: [], receivable: [], payable: [] } }
}

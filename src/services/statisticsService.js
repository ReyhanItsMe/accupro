/** Statistik: laporan utama bersumber dari jurnal; subledger AR/AP disambungkan tanpa hitung ganda. */
import { balanceSheet, cashFlowStatement, cashSummary, expenseBreakdown, incomeStatement, monthlySeries } from '../utils/reporting.js'

export const ADMIN_KINDS = [
  { key: 'invoice', label: 'Invoice', to: '/invoice' },
  { key: 'bills', label: 'Tagihan', to: '/bills' },
  { key: 'receivable', label: 'Piutang', to: '/receivable' },
  { key: 'payable', label: 'Hutang', to: '/payable' },
]

export function readAdminRecords() {
  return Object.fromEntries(ADMIN_KINDS.map(({ key }) => {
    try {
      const raw = JSON.parse(localStorage.getItem(`accupro.records.${key}`) ?? '[]')
      return [key, Array.isArray(raw) ? raw : []]
    } catch { return [key, []] }
  }))
}

const localISO = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

function summarizeLinked(kind, items, todayISO, cutoffISO) {
  const list = Array.isArray(items) ? items : []
  const open = list.filter(item => Number.isFinite(item.outstanding) && item.outstanding > 0)
  const receivable = kind === 'AR'
  return {
    key: receivable ? 'receivable' : 'payable',
    label: receivable ? 'Invoice / Piutang' : 'Tagihan / Utang',
    to: receivable ? '/invoice' : '/bills',
    count: list.length,
    openCount: open.length,
    outstanding: open.reduce((sum, item) => sum + item.outstanding, 0),
    overdue: open.filter(item => item.due_date && item.due_date < todayISO).length,
    dueSoon: open.filter(item => item.due_date && item.due_date >= todayISO && item.due_date <= cutoffISO).length,
  }
}

export function buildStatistics(journals = [], records = {}, today = new Date(), periodJournals = journals, linkedOpenItems = null) {
  const todayISO = localISO(today)
  const cutoff = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7)
  const cutoffISO = localISO(cutoff)
  const administrative = linkedOpenItems
    ? [summarizeLinked('AR', linkedOpenItems.AR, todayISO, cutoffISO), summarizeLinked('AP', linkedOpenItems.AP, todayISO, cutoffISO)]
    : ADMIN_KINDS.map(({ key, label, to }) => {
      const list = Array.isArray(records[key]) ? records[key].filter(item => item && typeof item === 'object') : []
      const open = list.filter(item => !item.paid)
      const safeAmount = item => Number.isFinite(item.amount) && item.amount > 0 ? item.amount : 0
      return {
        key, label, to, count: list.length, openCount: open.length,
        outstanding: open.reduce((sum, item) => sum + safeAmount(item), 0),
        overdue: open.filter(item => item.due && item.due < todayISO).length,
        dueSoon: open.filter(item => item.due && item.due >= todayISO && item.due <= cutoffISO).length,
      }
    })

  return {
    journalCount: journals.length,
    periodCount: periodJournals.length,
    sheet: balanceSheet(journals), // posisi kumulatif; filter bulan tidak mengubah saldo neraca
    cash: cashSummary(journals),
    income: incomeStatement(periodJournals),
    flow: cashFlowStatement(periodJournals),
    series: monthlySeries(journals, 6),
    expenses: expenseBreakdown(periodJournals),
    administrative,
    adminOpenCount: administrative.reduce((sum, row) => sum + row.openCount, 0),
    adminOutstanding: administrative.reduce((sum, row) => sum + row.outstanding, 0),
    overdueCount: administrative.reduce((sum, row) => sum + row.overdue, 0),
    dueSoonCount: administrative.reduce((sum, row) => sum + row.dueSoon, 0),
  }
}

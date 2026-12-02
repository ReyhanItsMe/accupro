/**
 * Kalkulasi ringkasan dari daftar jurnal (murni, tanpa efek samping).
 * Dipakai Dashboard, Laporan, Buku Besar. Nanti bisa diganti/dilengkapi query SQL di backend Go.
 *
 * Kode akun: 1-xxx Aset, 2-xxx Kewajiban, 3-xxx Ekuitas, 4-xxx Pendapatan, 5-xxx Beban.
 */

export const CASH_CODES = ['1-1000', '1-1100', '1101', '1102'] // legacy and current Kas & Bank
export const INCOME_PREFIX = '4'
export const EXPENSE_PREFIX = '5'

export const ACCOUNT_TYPES = {
  '1': 'Aset',
  '2': 'Kewajiban',
  '3': 'Ekuitas',
  '4': 'Pendapatan',
  '5': 'Beban',
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const MONTH_LONG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

const toInt = (value) => {
  const n = Number(value)
  return Number.isFinite(n) ? Math.round(n) : 0
}

const sumBy = (items, pick) => items.reduce((total, item) => total + pick(item), 0)

/** Klasifikasi akun dari kode: "1-1000" → "Aset" */
export function accountType(code = '') {
  return ACCOUNT_TYPES[code.charAt(0)] ?? 'Lainnya'
}

/** "2026-11-25" → "2026-11" */
export function monthKey(iso) {
  return iso.slice(0, 7)
}

/** "2026-11" → "Nov" */
export function monthShortLabel(key) {
  return MONTH_SHORT[Number(key.slice(5, 7)) - 1] ?? key
}

/** "2026-11" → "November 2026" */
export function monthLongLabel(key) {
  return `${MONTH_LONG[Number(key.slice(5, 7)) - 1] ?? key} ${key.slice(0, 4)}`
}

/** Tanggal terbaru dari daftar jurnal (string ISO), atau '' bila kosong. */
export function latestDate(journals = []) {
  return journals.reduce((max, journal) => (journal.date > max ? journal.date : max), '')
}

/** Bulan terakhir yang punya transaksi ("YYYY-MM"), atau null. */
export function latestMonth(journals = []) {
  const latest = latestDate(journals)
  return latest ? monthKey(latest) : null
}

/** Daftar bulan unik yang punya transaksi, terbaru dulu: [{ key, label }] */
export function availableMonths(journals = []) {
  const keys = [...new Set(journals.map((journal) => monthKey(journal.date)))].sort().reverse()
  return keys.map((key) => ({ key, label: monthLongLabel(key) }))
}

/** Rentang tanggal sebuah bulan: { start: "YYYY-MM-01", end: "YYYY-MM-DD" } */
export function monthBounds(key) {
  const year = Number(key.slice(0, 4))
  const month = Number(key.slice(5, 7))
  const lastDay = new Date(year, month, 0).getDate()
  return { start: `${key}-01`, end: `${key}-${String(lastDay).padStart(2, '0')}` }
}

/** Jurnal dalam rentang tanggal ISO inklusif. */
export function filterByRange(journals = [], startIso, endIso) {
  return journals.filter((journal) => journal.date >= startIso && journal.date <= endIso)
}

/** Saldo sebuah akun (Debit − Kredit). */
export function balanceOf(journals = [], code) {
  return journals
    .flatMap((journal) => journal.lines)
    .filter((line) => line.accountCode === code)
    .reduce((sum, line) => sum + toInt(line.debit) - toInt(line.credit), 0)
}

/** Saldo kas: { kas, bank, total } */
export function cashSummary(journals = []) {
  const kas = balanceOf(journals, CASH_CODES[0]) + balanceOf(journals, CASH_CODES[2])
  const bank = balanceOf(journals, CASH_CODES[1]) + balanceOf(journals, CASH_CODES[3])
  return { kas, bank, total: kas + bank }
}

/** Arus kas (masuk/keluar/netto) pada rentang tanggal ISO inklusif, untuk akun kas & bank. */
export function cashFlowInRange(journals = [], startIso, endIso) {
  let inflow = 0
  let outflow = 0
  for (const journal of journals) {
    if (journal.date < startIso || journal.date > endIso) continue
    for (const line of journal.lines) {
      if (!CASH_CODES.includes(line.accountCode)) continue
      inflow += toInt(line.debit)
      outflow += toInt(line.credit)
    }
  }
  return { inflow, outflow, net: inflow - outflow }
}

/**
 * Deret bulanan N bulan terakhir (berakhir di bulan transaksi terakhir).
 * @returns {Array<{ key: string, label: string, pemasukan: number, pengeluaran: number }>}
 */
export function monthlySeries(journals = [], months = 6) {
  const latest = latestDate(journals)
  if (!latest) return []

  const endYear = Number(latest.slice(0, 4))
  const endMonth = Number(latest.slice(5, 7)) // 1-12

  const keys = Array.from({ length: months }, (_, i) => {
    const idx = endMonth - 1 - (months - 1 - i) // bulan 0-based, bisa negatif
    const year = endYear + Math.floor(idx / 12)
    const month = ((idx % 12) + 12) % 12
    return { key: `${year}-${String(month + 1).padStart(2, '0')}`, label: MONTH_SHORT[month] }
  })

  const rows = new Map(keys.map((k) => [k.key, { ...k, pemasukan: 0, pengeluaran: 0 }]))
  for (const journal of journals) {
    if (journal.kind === 'CLOSING') continue
    const row = rows.get(monthKey(journal.date))
    if (!row) continue
    for (const line of journal.lines) {
      if (line.accountCode.startsWith(INCOME_PREFIX)) row.pemasukan += toInt(line.credit)
      else if (line.accountCode.startsWith(EXPENSE_PREFIX)) row.pengeluaran += toInt(line.debit)
    }
  }
  return keys.map((k) => rows.get(k.key))
}

/** Komposisi beban per akun (terbesar dulu): [{ code, name, value }] */
export function expenseBreakdown(journals = []) {
  return accountBalances(journals.filter(journal => journal.kind !== 'CLOSING'))
    .filter((account) => account.code.startsWith(EXPENSE_PREFIX))
    .map((account) => ({ code: account.code, name: account.name, value: account.debit - account.credit }))
    .filter((account) => account.value > 0)
    .sort((a, b) => b.value - a.value)
}

/** Mutasi & saldo per akun (hanya akun yang punya mutasi), urut kode: { code, name, type, debit, credit, saldoDebit, saldoKredit } */
export function accountBalances(journals = []) {
  const map = new Map()
  for (const journal of journals) {
    for (const line of journal.lines) {
      const current = map.get(line.accountCode) ?? {
        code: line.accountCode,
        name: line.accountName,
        type: accountType(line.accountCode),
        debit: 0,
        credit: 0,
      }
      current.debit += toInt(line.debit)
      current.credit += toInt(line.credit)
      map.set(line.accountCode, current)
    }
  }
  return [...map.values()]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((account) => ({
      ...account,
      saldoDebit: Math.max(account.debit - account.credit, 0),
      saldoKredit: Math.max(account.credit - account.debit, 0),
    }))
}

/** Saldo berjalan per baris untuk satu akun (Buku Besar): [{ id, date, description, debit, credit, balance }] */
export function ledgerForAccount(journals = [], code) {
  const rows = journals
    .flatMap((journal) =>
      journal.lines
        .filter((line) => line.accountCode === code)
        .map((line, index) => ({
          id: `${journal.id}-${index}`,
          date: journal.date,
          description: journal.description,
          ref: journal.id,
          debit: toInt(line.debit),
          credit: toInt(line.credit),
        })),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))

  let balance = 0
  return rows.map((row) => {
    balance += row.debit - row.credit
    return { ...row, balance }
  })
}

/**
 * Neraca (kumulatif s/d tanggal terakhir data): Aset = Kewajiban + Ekuitas (+ laba berjalan).
 * labaBerjalan = total pendapatan − total beban sepanjang masa.
 */
export function balanceSheet(journals = []) {
  const balances = accountBalances(journals)
  const pick = (prefix) => balances.filter((account) => account.code.startsWith(prefix))

  const aset = pick('1').map((a) => ({ ...a, saldo: a.debit - a.credit }))
  const kewajiban = pick('2').map((a) => ({ ...a, saldo: a.credit - a.debit }))
  const ekuitas = pick('3').map((a) => ({ ...a, saldo: a.credit - a.debit }))

  const totalPendapatan = sumBy(pick(INCOME_PREFIX), (a) => a.credit - a.debit)
  const totalBeban = sumBy(pick(EXPENSE_PREFIX), (a) => a.debit - a.credit)
  const labaBerjalan = totalPendapatan - totalBeban

  const totalAset = sumBy(aset, (a) => a.saldo)
  const totalKewajiban = sumBy(kewajiban, (a) => a.saldo)
  const totalEkuitas = sumBy(ekuitas, (a) => a.saldo) + labaBerjalan

  return {
    aset,
    kewajiban,
    ekuitas,
    labaBerjalan,
    totalAset,
    totalKewajiban,
    totalEkuitas,
    balanced: totalAset === totalKewajiban + totalEkuitas,
  }
}

/** Laba rugi (periode = jurnal yang diberikan): { pendapatan, beban, totalPendapatan, totalBeban, labaBersih } */
export function incomeStatement(journals = []) {
  const balances = accountBalances(journals.filter(journal => journal.kind !== 'CLOSING'))
  const pendapatan = balances
    .filter((a) => a.code.startsWith(INCOME_PREFIX))
    .map((a) => ({ ...a, saldo: a.credit - a.debit }))
  const beban = balances
    .filter((a) => a.code.startsWith(EXPENSE_PREFIX))
    .map((a) => ({ ...a, saldo: a.debit - a.credit }))

  const totalPendapatan = sumBy(pendapatan, (a) => a.saldo)
  const totalBeban = sumBy(beban, (a) => a.saldo)
  return { pendapatan, beban, totalPendapatan, totalBeban, labaBersih: totalPendapatan - totalBeban }
}

/**
 * Laporan arus kas (metode langsung, sederhana) untuk jurnal yang diberikan:
 * { masuk: [{ date, description, counterpart, amount }], keluar: [...], totalMasuk, totalKeluar, net }
 */
export function cashFlowStatement(journals = []) {
  const masuk = []
  const keluar = []

  for (const journal of journals) {
    for (const line of journal.lines) {
      if (!CASH_CODES.includes(line.accountCode)) continue
      const counterpart = journal.lines.find((other) => other !== line)?.accountName ?? '-'
      const entry = {
        id: `${journal.id}-${line.accountCode}-${line.debit ? 'd' : 'k'}`,
        date: journal.date,
        description: journal.description,
        counterpart,
        amount: line.debit > 0 ? toInt(line.debit) : toInt(line.credit),
      }
      if (line.debit > 0) masuk.push(entry)
      else if (line.credit > 0) keluar.push(entry)
    }
  }

  const byDate = (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)
  masuk.sort(byDate)
  keluar.sort(byDate)

  const totalMasuk = sumBy(masuk, (e) => e.amount)
  const totalKeluar = sumBy(keluar, (e) => e.amount)
  return { masuk, keluar, totalMasuk, totalKeluar, net: totalMasuk - totalKeluar }
}

/** Tab Statistik: satu tempat untuk seluruh angka jurnal, laporan, dan catatan administrasi lokal. */
import Workspace from '../../components/layout/Workspace.jsx'
import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router'
import { FiActivity, FiAlertCircle, FiArrowRight, FiBarChart2, FiBookOpen, FiCreditCard, FiDatabase, FiDollarSign, FiPieChart, FiTrendingUp } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import Select from '../../components/atoms/Select.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { journalService } from '../../services/journalService.js'
import { buildStatistics, readAdminRecords } from '../../services/statisticsService.js'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { availableMonths, filterByRange, monthBounds } from '../../utils/reporting.js'
import { formatRupiah } from '../../utils/formatters.js'

const MonthlyChart = lazy(() => import('../../components/organisms/MonthlyChart.jsx'))
const ExpenseDonut = lazy(() => import('../../components/organisms/ExpenseDonut.jsx'))
const activityLinks = [
  { to: '/journal', label: 'Daftar Jurnal', icon: FiBookOpen },
  { to: '/reports', label: 'Semua Laporan', icon: FiBarChart2 },
  { to: '/storage', label: 'Cadangkan & Pulihkan', icon: FiDatabase },
]

function localISO(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function StatisticsPage() {
  const { data, isLoading, error, refresh } = useAsyncData(async () => {
    const [journals, accounts] = await Promise.all([journalService.listJournals(), journalService.listAccounts()])
    if (!isRealBackend()) return { journals, accounts, linkedOpenItems: null }
    const asOf = localISO(new Date())
    const [receivables, payables] = await Promise.all([
      callBackend('get_open_items', { kind: 'AR', as_of: asOf }),
      callBackend('get_open_items', { kind: 'AP', as_of: asOf }),
    ])
    return {
      journals,
      accounts,
      linkedOpenItems: { AR: receivables.items ?? [], AP: payables.items ?? [] },
    }
  })
  const [period, setPeriod] = useState('all')
  const journals = data?.journals ?? []
  const accountCount = data?.accounts?.length ?? 0
  const months = availableMonths(journals)
  const bounds = period !== 'all' ? monthBounds(period) : null
  const selected = bounds ? filterByRange(journals, bounds.start, bounds.end) : journals
  const connected = Boolean(data?.linkedOpenItems)
  const stats = buildStatistics(journals, connected ? {} : readAdminRecords(), new Date(), selected, data?.linkedOpenItems)
  const periodLabel = period === 'all' ? 'Seluruh periode' : months.find(item => item.key === period)?.label ?? period

  return <div className="space-y-5">
    <PageHeader dataTour="statistics-page" art eyebrow="Pusat wawasan" title="Statistik" subtitle="Satu pandangan untuk transaksi, posisi usaha, arus kas, serta catatan yang perlu ditindaklanjuti." />
    {error ? <div role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700"><FiAlertCircle className="mr-2 inline" aria-hidden />Gagal memuat statistik: {error.message}<Button size="sm" variant="secondary" className="ml-2" onClick={refresh}>Coba lagi</Button></div> : <>
      <div className="grid gap-3 sm:grid-cols-[1fr_190px] sm:items-end"><div><h2 className="text-base font-bold">Ringkasan usaha</h2><p className="text-xs text-slate-500">{periodLabel} · {connected ? 'jurnal dan rincian piutang/utang' : 'contoh jurnal dan catatan lama'}.</p></div><Select id="statistics-period" label="Periode analisis" value={period} onChange={event => setPeriod(event.target.value)}><option value="all">Seluruh periode</option>{months.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}</Select></div>
      <Workspace aside={<>
      <section className="space-y-3"><div className="flex flex-wrap items-end justify-between gap-2 px-1"><div><h2 className="text-base font-bold">{connected ? 'Piutang & Utang Terhubung' : 'Administrasi & Tagihan'}</h2><p className="text-xs text-slate-500">{connected ? 'Rincian piutang dan utang memakai angka yang sama dengan jurnal dan laporan.' : 'Catatan pratinjau belum masuk ke jurnal pembukuan.'}</p></div><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">{stats.adminOpenCount} belum lunas</span></div>
        <div className="grid grid-cols-2 gap-3"><InsightCard icon={FiDollarSign} label="Total belum lunas" value={formatRupiah(stats.adminOutstanding)} tone="amber" /><InsightCard icon={FiAlertCircle} label="Perlu perhatian" value={stats.overdueCount + stats.dueSoonCount} detail={`${stats.overdueCount} lewat tempo · ${stats.dueSoonCount} dekat jatuh tempo`} tone="rose" /></div>
        <div className="grid gap-2 sm:grid-cols-2">{stats.administrative.map(row => <Link key={row.key} to={row.to} className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99]"><span className="min-w-0"><strong className="block truncate text-sm">{row.label}</strong><span className="block truncate text-xs text-slate-500">{row.openCount} dari {row.count} belum lunas{row.overdue ? ` · ${row.overdue} terlambat` : ''}</span></span><span className="shrink-0 text-right"><strong className="block text-xs tabular-nums text-blue-700">{formatRupiah(row.outstanding)}</strong><FiArrowRight className="ml-auto mt-1 text-blue-500 transition-transform group-hover:translate-x-0.5" aria-hidden /></span></Link>)}</div>
      </section>
      <section className="space-y-2"><h2 className="px-1 text-base font-bold">Lanjutkan ke</h2><div className="grid gap-2 sm:grid-cols-3">{activityLinks.map(({to,label,icon:Icon}) => <Link key={to} to={to} className="flex items-center gap-2 rounded-xl border border-blue-100 bg-white p-3 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-50"><Icon aria-hidden /> {label} <FiArrowRight className="ml-auto" aria-hidden /></Link>)}</div></section>
      </>}>
      {isLoading ? <div aria-busy="true" className="grid grid-cols-2 gap-3 sm:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div> : <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <InsightCard icon={FiCreditCard} label="Saldo Kas & Bank" value={formatRupiah(stats.cash.total)} detail="Kumulatif, semua periode" tone="blue" />
          <InsightCard icon={FiTrendingUp} label="Pendapatan" value={formatRupiah(stats.income.totalPendapatan)} detail={periodLabel} tone="emerald" />
          <InsightCard icon={FiActivity} label="Pengeluaran" value={formatRupiah(stats.income.totalBeban)} detail={periodLabel} tone="rose" />
          <InsightCard icon={FiDollarSign} label="Laba bersih" value={formatRupiah(stats.income.labaBersih)} detail="Pendapatan − beban" tone="violet" />
          <InsightCard icon={FiPieChart} label="Total aset" value={formatRupiah(stats.sheet.totalAset)} detail="Neraca kumulatif" tone="blue" />
          <InsightCard icon={FiBookOpen} label="Jurnal periode" value={stats.periodCount} detail={`${stats.journalCount} jurnal · ${accountCount} akun`} tone="amber" />
        </div>
        <div className="rounded-2xl bg-linear-to-r from-slate-900 to-blue-950 p-4 text-white shadow-lg shadow-slate-900/10"><p className="text-xs text-blue-200">Arus kas bersih · {periodLabel}</p><div className="mt-1 flex flex-wrap items-baseline justify-between gap-2"><p className="text-2xl font-bold tabular-nums">{formatRupiah(stats.flow.net)}</p><Link to="/reports/cash-flow" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-200 hover:text-white">Detail arus kas <FiArrowRight aria-hidden /></Link></div><p className="mt-2 text-xs text-slate-300">Masuk {formatRupiah(stats.flow.totalMasuk)} · Keluar {formatRupiah(stats.flow.totalKeluar)}</p></div>
        <section aria-label="Tren keuangan enam bulan" className="space-y-2"><div className="flex items-end justify-between gap-2 px-1"><div><h2 className="text-base font-bold">Pemasukan vs Pengeluaran</h2><p className="text-xs text-slate-500">Tren enam bulan terakhir · seluruh jurnal.</p></div><Link to="/reports" className="shrink-0 text-xs font-semibold text-blue-700 hover:underline">Laporan →</Link></div><Suspense fallback={<Skeleton className="h-60 rounded-2xl" />}><MonthlyChart data={stats.series} /></Suspense></section>
        <div className="grid gap-5 sm:grid-cols-2"><section aria-label="Komposisi pengeluaran" className="space-y-2"><h2 className="px-1 text-base font-bold">Komposisi Beban</h2><Suspense fallback={<Skeleton className="h-44 rounded-2xl" />}><ExpenseDonut data={stats.expenses} /></Suspense></section>
          <section className="space-y-2"><h2 className="px-1 text-base font-bold">Posisi Neraca</h2><div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="space-y-3 text-sm">{[['Aset', stats.sheet.totalAset], ['Kewajiban', stats.sheet.totalKewajiban], ['Ekuitas + laba berjalan', stats.sheet.totalEkuitas]].map(([label, value]) => <div key={label} className="flex justify-between gap-2 border-b border-slate-100 pb-2 last:border-0"><span className="text-slate-500">{label}</span><strong className="text-right tabular-nums">{formatRupiah(value)}</strong></div>)}</div><p className={`mt-3 rounded-lg px-2 py-1 text-xs font-semibold ${stats.sheet.balanced ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{stats.sheet.balanced ? '✓ Neraca seimbang' : '⚠ Periksa keseimbangan neraca'}</p></div></section></div>
      </>}
      <p className="text-xs leading-relaxed text-slate-500">Saldo Kas/Bank dan Neraca selalu dihitung dari awal pembukuan hingga tanggal yang dipilih. Pendapatan, beban, laba, dan arus kas mengikuti periode. {connected ? 'Invoice dan tagihan memakai catatan yang sama dengan jurnal, sehingga jumlahnya tidak dihitung dua kali.' : 'Invoice dan tagihan dari catatan lama hanya menjadi pengingat dan belum memengaruhi laporan.'}</p>
      </Workspace>
    </>}
  </div>
}

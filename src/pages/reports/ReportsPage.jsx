/** Ringkasan laporan: kartu interaktif + tren 6 bulan yang dihitung dari jurnal. */
import { lazy, Suspense } from 'react'
import { Link } from 'react-router'
import { FiPieChart, FiTrendingUp, FiActivity, FiArrowRight, FiAlertCircle, FiBarChart2 } from 'react-icons/fi'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import Button from '../../components/atoms/Button.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { journalService } from '../../services/journalService.js'
import { balanceSheet, incomeStatement, cashFlowStatement, monthlySeries } from '../../utils/reporting.js'
import { formatRupiah } from '../../utils/formatters.js'

const MonthlyChart = lazy(() => import('../../components/organisms/MonthlyChart.jsx'))
export default function ReportsPage() {
  const { data, isLoading, error, refresh } = useAsyncData(() => journalService.listJournals())
  const journals = data ?? []
  const sheet = balanceSheet(journals)
  const income = incomeStatement(journals)
  const flow = cashFlowStatement(journals)
  const cards = [
    { to: '/reports/balance-sheet', label: 'Neraca', caption: 'Posisi aset · kumulatif', amount: sheet.totalAset, icon: FiPieChart, tone: 'blue' },
    { to: '/reports/income-statement', label: 'Laba Rugi', caption: 'Pendapatan − beban', amount: income.labaBersih, icon: FiTrendingUp, tone: 'emerald' },
    { to: '/reports/cash-flow', label: 'Arus Kas', caption: 'Kas masuk − keluar', amount: flow.net, icon: FiActivity, tone: 'violet' },
    { to: '/reports/equity-changes', label: 'Perubahan Modal', caption: 'Saldo modal akhir', amount: sheet.totalEkuitas, icon: FiTrendingUp, tone: 'blue' },
    { to: '/reports/trial-balance', label: 'Neraca Saldo', caption: 'Sebelum dan sesudah penyesuaian', amount: null, icon: FiPieChart, tone: 'violet' },
    { to: '/reports/budget', label: 'Anggaran & Rasio', caption: 'Target dan realisasi bulanan', amount: null, icon: FiBarChart2, tone: 'blue' },
  ]
  return <div className="space-y-5">
    <PageHeader dataTour="reports-page" art eyebrow="Wawasan keuangan" title="Laporan" subtitle="Ubah transaksi menjadi gambaran yang mudah dibaca dan ditindaklanjuti." />
    {error ? <div role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-700"><FiAlertCircle className="mr-2 inline" aria-hidden />{error.message}<Button variant="secondary" size="sm" className="ml-2" onClick={refresh}>Coba lagi</Button></div> : <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {isLoading ? Array.from({length:4},(_,i)=><Skeleton key={i} className="h-28 rounded-2xl" />) : cards.filter(card=>card.amount!==null).map(card=><InsightCard key={card.to} icon={card.icon} label={card.label} value={formatRupiah(card.amount)} detail={card.caption} tone={card.tone} />)}
      </div>
      <div className="flex items-end justify-between px-1"><div><h2 className="text-base font-bold">Tren enam bulan</h2><p className="text-xs text-slate-500">Pemasukan dan pengeluaran dari jurnal.</p></div><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-700">Data aktual</span></div>
      {isLoading ? <Skeleton className="h-60 rounded-2xl" /> : <Suspense fallback={<Skeleton className="h-60 rounded-2xl" />}><MonthlyChart data={monthlySeries(journals,6)} /></Suspense>}
      <section className="space-y-2"><h2 className="px-1 text-base font-bold">Jelajahi laporan</h2>
        {cards.map(({to,label,caption,icon:Icon,tone})=><Link key={to} to={to} className="group flex min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99]"><span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${tone==='emerald'?'bg-emerald-50 text-emerald-700':tone==='violet'?'bg-violet-50 text-violet-700':'bg-blue-50 text-blue-700'}`}><Icon className="h-5 w-5" aria-hidden /></span><span className="min-w-0 flex-1"><strong className="block truncate text-sm">{label}</strong><span className="text-xs text-slate-500">{caption}</span></span><FiArrowRight className="h-4 w-4 shrink-0 text-blue-600 transition-transform group-hover:translate-x-1" aria-hidden /></Link>)}
      </section>
    </>}
    <p className="text-xs leading-relaxed text-slate-500">Neraca menghitung saldo dari awal pembukuan. Laba Rugi dan Arus Kas bisa disaring per bulan. Angka berasal dari jurnal, bukan dari tagihan yang belum dicatat.</p>
  </div>
}

/** Ringkasan laporan: kartu interaktif + tren 6 bulan yang dihitung dari jurnal. */
import { lazy, Suspense } from 'react'
import { FiPieChart, FiTrendingUp, FiActivity, FiAlertCircle, FiBarChart2 } from 'react-icons/fi'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import Button from '../../components/atoms/Button.jsx'
import StatStrip from '../../components/molecules/StatStrip.jsx'
import LinkList from '../../components/molecules/LinkList.jsx'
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
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-5">
      {isLoading ? <div aria-busy="true" className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-slate-200/80 sm:grid-cols-4">{Array.from({length:4},(_,i)=><div key={i} className="bg-white p-4"><Skeleton className="h-3 w-16" /><Skeleton className="mt-2 h-6 w-24" /></div>)}</div> : <StatStrip items={cards.filter(card=>card.amount!==null).map(card=>({ label: card.label, value: formatRupiah(card.amount), detail: card.caption }))} />}
      <div className="flex items-end justify-between px-1"><div><h2 className="text-base font-bold">Tren enam bulan</h2><p className="text-xs text-slate-500">Pemasukan dan pengeluaran dari jurnal.</p></div><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-700">Data aktual</span></div>
      {isLoading ? <Skeleton className="h-60 rounded-2xl" /> : <Suspense fallback={<Skeleton className="h-60 rounded-2xl" />}><MonthlyChart data={monthlySeries(journals,6)} /></Suspense>}
      </div>
      <section className="space-y-2 lg:sticky lg:top-24"><h2 className="px-1 text-base font-bold">Jelajahi laporan</h2>
        <LinkList groups={[{ links: cards.map(({ to, label, caption, icon, tone }) => ({ to, title: label, caption, icon, tone })) }]} />
      </section>
      </div>
    </>}
    <p className="text-xs leading-relaxed text-slate-500">Neraca menghitung saldo dari awal pembukuan. Laba Rugi dan Arus Kas bisa disaring per bulan. Angka berasal dari jurnal, bukan dari tagihan yang belum dicatat.</p>
  </div>
}

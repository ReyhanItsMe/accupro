/** Tiga laporan nyata dihitung dari jurnal. Filter bulan untuk Laba Rugi dan Arus Kas. */
import { useState } from 'react'
import { FiAlertCircle, FiPieChart, FiTrendingUp, FiActivity } from 'react-icons/fi'
import Select from '../../components/atoms/Select.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import BackLink from '../../components/molecules/BackLink.jsx'
import ReportTable from '../../components/organisms/ReportTable.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { journalService } from '../../services/journalService.js'
import { availableMonths, balanceSheet, cashFlowStatement, filterByRange, incomeStatement, monthBounds, latestDate } from '../../utils/reporting.js'
import { formatRupiah } from '../../utils/formatters.js'

const CONFIG = {
  balance: { title: 'Neraca', subtitle: 'Posisi aset, kewajiban, dan ekuitas.' },
  income: { title: 'Laba Rugi', subtitle: 'Pendapatan dan beban pada periode terpilih.' },
  cash: { title: 'Arus Kas', subtitle: 'Mutasi kas dan bank pada periode terpilih.' },
}

export default function ReportDetailPage({ kind }) {
  const [period, setPeriod] = useState('all')
  const { data, isLoading, error, refresh } = useAsyncData(() => journalService.listJournals())
  const journals = data ?? []
  const months = availableMonths(journals)
  const periodJournals = period === 'all' ? journals : filterByRange(journals, monthBounds(period).start, monthBounds(period).end)
  const { title, subtitle } = CONFIG[kind]

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <BackLink to="/reports" label="Kembali ke Semua Laporan" />
        <PageHeader dataTour={kind === 'balance' ? 'report-balance-sheet' : kind === 'income' ? 'report-income-statement' : 'report-cash-flow'} art eyebrow="Laporan keuangan" title={title} subtitle={subtitle} />
      </div>
      {kind === 'balance' ? <p className="text-xs text-slate-500">Kumulatif sampai {latestDate(journals) || 'belum ada data'} · bukan filter bulanan.</p> :
        <Select label="Periode" id="report-period" value={period} onChange={(event) => setPeriod(event.target.value)}>
          <option value="all">Seluruh periode</option>
          {months.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
        </Select>}
      {error ? <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700"><FiAlertCircle className="inline" aria-hidden /> {error.message} <button onClick={refresh} className="underline">Coba lagi</button></div> :
        isLoading ? <div aria-busy="true" className="space-y-3"><Skeleton className="h-40 w-full rounded-2xl" /><Skeleton className="h-40 w-full rounded-2xl" /></div> : <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
          <aside className="order-1 grid grid-cols-2 gap-3 lg:sticky lg:top-24 lg:order-2 lg:grid-cols-1">{kind === 'balance' ? <>
            <InsightCard icon={FiPieChart} label="Total aset" value={formatRupiah(balanceSheet(journals).totalAset)} tone="blue" />
            <InsightCard icon={FiActivity} label="Total kewajiban" value={formatRupiah(balanceSheet(journals).totalKewajiban)} tone="violet" />
          </> : kind === 'income' ? <>
            <InsightCard icon={FiTrendingUp} label="Pendapatan" value={formatRupiah(incomeStatement(periodJournals).totalPendapatan)} tone="emerald" />
            <InsightCard icon={FiActivity} label="Beban" value={formatRupiah(incomeStatement(periodJournals).totalBeban)} tone="rose" />
          </> : <>
            <InsightCard icon={FiTrendingUp} label="Kas masuk" value={formatRupiah(cashFlowStatement(periodJournals).totalMasuk)} tone="emerald" />
            <InsightCard icon={FiActivity} label="Kas keluar" value={formatRupiah(cashFlowStatement(periodJournals).totalKeluar)} tone="rose" />
          </>}</aside>
          <div className="order-2 min-w-0 space-y-4 lg:order-1">
            {kind === 'balance' ? <BalanceContent journals={journals} /> : kind === 'income' ? <IncomeContent journals={periodJournals} /> : <CashContent journals={periodJournals} />}
          </div>
        </div>}
    </div>
  )
}

function BalanceContent({ journals }) {
  const sheet = balanceSheet(journals)
  const rows = (list) => list.map((a) => ({ label: `${a.code} · ${a.name}`, amount: a.saldo }))
  return <>
    <ReportTable caption="Aset" rows={rows(sheet.aset)} total={{ label: 'Total Aset', amount: sheet.totalAset }} />
    <ReportTable caption="Kewajiban" rows={rows(sheet.kewajiban)} total={{ label: 'Total Kewajiban', amount: sheet.totalKewajiban }} />
    <ReportTable caption="Ekuitas" rows={[...rows(sheet.ekuitas), { label: 'Laba berjalan', amount: sheet.labaBerjalan }]} total={{ label: 'Total Ekuitas', amount: sheet.totalEkuitas }} negativeAsDanger />
    <div role="status" className={`rounded-xl p-3 text-sm font-semibold ${sheet.balanced ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
      {sheet.balanced ? '✓ Neraca seimbang' : `⚠ Neraca tidak seimbang: selisih ${formatRupiah(sheet.totalAset - sheet.totalKewajiban - sheet.totalEkuitas)}`}
    </div>
  </>
}

function IncomeContent({ journals }) {
  const income = incomeStatement(journals)
  const rows = (list) => list.map((a) => ({ label: `${a.code} · ${a.name}`, amount: a.saldo }))
  return <>
    <ReportTable caption="Pendapatan" rows={rows(income.pendapatan)} total={{ label: 'Total Pendapatan', amount: income.totalPendapatan }} />
    <ReportTable caption="Beban" rows={rows(income.beban)} total={{ label: 'Total Beban', amount: income.totalBeban }} />
    <div className="rounded-2xl bg-blue-50 p-4"><p className="text-xs text-blue-700">Laba / Rugi Bersih</p><p className={`text-2xl font-bold tabular-nums ${income.labaBersih < 0 ? 'text-red-600' : 'text-blue-800'}`}>{formatRupiah(income.labaBersih)}</p></div>
  </>
}

function CashContent({ journals }) {
  const flow = cashFlowStatement(journals)
  // Transfer internal kas ↔ bank tampil di masing-masing sisi namun saling meniadakan di netto.
  const rows = (list) => list.map((e) => ({ label: `${e.date} · ${e.description}`, amount: e.amount }))
  return <>
    <p className="text-xs text-slate-500">Transfer antarkas & bank tercatat pada sisi masuk dan keluar; netto tidak berubah.</p>
    <ReportTable caption="Kas masuk" rows={rows(flow.masuk)} total={{ label: 'Total Masuk', amount: flow.totalMasuk }} />
    <ReportTable caption="Kas keluar" rows={rows(flow.keluar)} total={{ label: 'Total Keluar', amount: flow.totalKeluar }} />
    <div className="rounded-2xl bg-blue-50 p-4"><p className="text-xs text-blue-700">Arus Kas Bersih</p><p className="text-2xl font-bold text-blue-800 tabular-nums">{formatRupiah(flow.net)}</p></div>
  </>
}

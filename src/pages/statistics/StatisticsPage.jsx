/**
 * Tab Statistik: satu tempat untuk seluruh data yang tampil di aplikasi.
 * Sumber dimuat per bagian (lihat statisticsHub.js), sehingga satu sumber yang gagal
 * hanya memengaruhi bagiannya sendiri. Setiap bagian punya state memuat, kosong, error, dan coba lagi.
 */
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { FiArrowRight, FiRefreshCw } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import Select from '../../components/atoms/Select.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import StatStrip from '../../components/molecules/StatStrip.jsx'
import Workspace from '../../components/layout/Workspace.jsx'
import { journalService } from '../../services/journalService.js'
import { readAdminRecords } from '../../services/statisticsService.js'
import { buildStatisticsView, loadStatisticsSources } from '../../services/statisticsHub.js'
import { loadCosting } from '../../services/costingService.js'
import { getLocalNotificationSettings } from '../../services/localNotifications.js'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { availableMonths } from '../../utils/reporting.js'
import { formatRupiah } from '../../utils/formatters.js'
import { AlertList, StatsSection } from './StatsBlocks.jsx'
import { ActivitySection, BudgetSection, CategorySection, PayrollSection, ReceivablesSection, ShopSection, StockSection, SystemSection } from './StatisticsSections.jsx'

const MonthlyChart = lazy(() => import('../../components/organisms/MonthlyChart.jsx'))
const ExpenseDonut = lazy(() => import('../../components/organisms/ExpenseDonut.jsx'))

const SECTIONS = [
  { id: 'stats-keuangan', label: 'Keuangan' },
  { id: 'stats-kasir', label: 'Kasir & Toko' },
  { id: 'stats-stok', label: 'Stok & Aset' },
  { id: 'stats-sdm', label: 'SDM & Pajak' },
  { id: 'stats-piutang', label: 'Piutang & Bank' },
  { id: 'stats-anggaran', label: 'Anggaran' },
  { id: 'stats-riwayat', label: 'Riwayat' },
  { id: 'stats-kategori', label: 'Kategori' },
  { id: 'stats-sistem', label: 'Sistem' },
]

// Adaptor tipis agar statisticsHub tidak mengimpor layanan secara langsung (mudah diuji).
const statsApi = {
  listJournals: () => journalService.listJournals(),
  listAccounts: () => journalService.listAccounts(),
  readAdminRecords: () => readAdminRecords(),
  getReminderSettings: async () => getLocalNotificationSettings(),
  call: (command, args) => callBackend(command, args),
  loadCosting: () => loadCosting(),
}

const MIN_SKELETON_MS = 300

function useStatisticsData(period, nonce) {
  const requestKey = `${period}|${nonce}`
  const [result, setResult] = useState({ key: null, loaded: null, error: null })
  const [latest, setLatest] = useState(null)

  useEffect(() => {
    let cancelled = false
    const started = performance.now()
    loadStatisticsSources(statsApi, { period, today: new Date(), isReal: isRealBackend() })
      .then(loaded => {
        const wait = Math.max(0, MIN_SKELETON_MS - (performance.now() - started))
        setTimeout(() => {
          if (cancelled) return
          setResult({ key: requestKey, loaded, error: null })
          setLatest(loaded)
        }, wait)
      })
      .catch(error => { if (!cancelled) setResult({ key: requestKey, loaded: null, error }) })
    return () => { cancelled = true }
  }, [period, nonce, requestKey])

  const loading = result.key !== requestKey
  return { loading, loaded: loading ? null : result.loaded, error: loading ? null : result.error, latest }
}

export default function StatisticsPage() {
  const [period, setPeriod] = useState('all')
  const [nonce, setNonce] = useState(0)
  const { loading, loaded, error, latest } = useStatisticsData(period, nonce)
  const refresh = () => setNonce(n => n + 1)

  // Daftar bulan memakai data terakhir yang termuat, supaya opsi tidak hilang saat memuat ulang.
  const months = useMemo(() => {
    const journals = latest?.sources?.journals?.status === 'ok' ? latest.sources.journals.data : []
    return availableMonths(journals)
  }, [latest])
  const view = useMemo(() => (loaded ? buildStatisticsView(loaded, { today: new Date() }) : null), [loaded])
  const periodLabel = period === 'all' ? 'Seluruh periode' : months.find(item => item.key === period)?.label ?? period
  const real = isRealBackend()

  const scrollTo = id => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }

  return <div className="space-y-5">
    <PageHeader dataTour="statistics-page" art eyebrow="Pusat wawasan" title="Statistik" subtitle="Satu pandangan untuk transaksi, posisi usaha, arus kas, dan hal yang perlu ditindaklanjuti. Setiap bagian dimuat sendiri." />

    <div className="flex flex-col gap-3 rounded-2xl bg-slate-50 p-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-1">
        <p className="text-xs text-slate-500">{periodLabel} · {real ? 'terhubung ke aplikasi' : 'mode uji, data contoh dan catatan lokal'}</p>
        {view && <p className="text-[11px] text-slate-400">Diperbarui {new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</p>}
      </div>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1 sm:w-56 sm:flex-none">
          <Select id="statistics-period" label="Periode analisis" value={period} onChange={event => setPeriod(event.target.value)}>
            <option value="all">Seluruh periode</option>
            {months.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
          </Select>
        </div>
        <Button variant="secondary" size="md" onClick={refresh} disabled={loading} aria-label="Muat ulang semua bagian Statistik"><FiRefreshCw aria-hidden className={loading ? 'animate-spin' : ''} /><span className="hidden sm:inline">Muat ulang</span></Button>
      </div>
    </div>

    <nav aria-label="Bagian Statistik" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
      {SECTIONS.map(section => <button key={section.id} type="button" onClick={() => scrollTo(section.id)} className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 transition-colors hover:bg-blue-50 hover:text-blue-700 hover:ring-blue-200 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none">{section.label}</button>)}
    </nav>

    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
      <span>Gagal memuat statistik: {error.message}</span>
      <Button size="sm" variant="secondary" onClick={refresh}><FiRefreshCw aria-hidden /> Coba lagi</Button>
    </div>}

    {!real && view && <p role="status" className="rounded-xl bg-blue-50 p-3 text-xs text-blue-900">Mode uji: bagian yang butuh aplikasi yang berjalan ditandai tidak tersedia. Jurnal dan catatan lokal tetap dihitung.</p>}

    {/* Perhatian: hal yang perlu ditindaklanjuti, paling atas */}
    <section id="stats-perhatian" aria-labelledby="stats-perhatian-title" className="scroll-mt-28 space-y-2">
      <div className="flex items-end justify-between gap-2 px-1">
        <h2 id="stats-perhatian-title" className="text-base font-bold text-slate-900">Perlu perhatian</h2>
        {view && view.alerts.length > 0 && <span className="text-xs font-semibold text-slate-500">{view.alerts.length} hal</span>}
      </div>
      {loading || !view ? <div aria-busy="true" className="space-y-2"><Skeleton className="h-16 w-full rounded-2xl" /><Skeleton className="h-16 w-full rounded-2xl" /></div> : <AlertList alerts={view.alerts} />}
    </section>

    {/* Keuangan: sisi utama, selalu paling atas setelah perhatian */}
    <FinanceSection view={view} loading={loading} onRetry={refresh} periodLabel={periodLabel} />

    {view ? <>
      <ShopSection view={view} loading={false} onRetry={refresh} periodLabel={periodLabel} />
      <StockSection view={view} loading={false} onRetry={refresh} periodLabel={periodLabel} />
      <PayrollSection view={view} loading={false} onRetry={refresh} periodLabel={periodLabel} />
      <ReceivablesSection view={view} loading={false} onRetry={refresh} periodLabel={periodLabel} />
      <BudgetSection view={view} loading={false} onRetry={refresh} periodLabel={periodLabel} />
      <ActivitySection view={view} loading={false} onRetry={refresh} periodLabel={periodLabel} />
      <CategorySection view={view} loading={false} onRetry={refresh} periodLabel={periodLabel} />
      <SystemSection view={view} loading={false} onRetry={refresh} />
    </> : <>
      <StatsSection id="stats-kasir" title="Kasir & Toko" status="loading" />
      <StatsSection id="stats-stok" title="Stok & Aset" status="loading" />
      <StatsSection id="stats-sdm" title="SDM & Pajak" status="loading" />
      <StatsSection id="stats-piutang" title="Piutang, Utang & Bank" status="loading" />
      <StatsSection id="stats-anggaran" title="Anggaran & Rasio" status="loading" />
      <StatsSection id="stats-riwayat" title="Aktivitas & Riwayat" status="loading" />
      <StatsSection id="stats-kategori" title="Kategori & Biaya Produksi" status="loading" />
      <StatsSection id="stats-sistem" title="Sistem & Data" status="loading" />
    </>}

    <p className="text-xs leading-relaxed text-slate-500">Saldo kas, bank, dan neraca dihitung dari awal pembukuan sampai tanggal hari ini. Pendapatan, beban, laba, dan arus kas mengikuti periode yang dipilih. Angka dari aplikasi yang berjalan memakai data yang sama dengan halaman sumbernya.</p>
  </div>
}

function FinanceSection({ view, loading, onRetry, periodLabel }) {
  const st = view?.status.finance ?? { status: 'loading', error: null, failed: [] }
  const core = view?.core
  const empty = !view || view.journalCount === 0
  return <StatsSection id="stats-keuangan" title="Keuangan" description={`${periodLabel} · dari jurnal dan neraca`}
    status={loading || !view ? 'loading' : st.status} error={st.error} failed={st.failed} onRetry={onRetry} empty={empty}
    emptyText="Belum ada jurnal. Catat transaksi pertama untuk melihat angka keuangan.">
    {core && <>
      <StatStrip items={[
        { label: 'Pendapatan', value: formatRupiah(core.income.totalPendapatan), detail: periodLabel },
        { label: 'Laba bersih', value: formatRupiah(core.income.labaBersih), detail: 'pendapatan dikurangi beban' },
        { label: 'Beban', value: formatRupiah(core.income.totalBeban), detail: periodLabel },
        { label: 'Saldo kas & bank', value: formatRupiah(core.cash.total), detail: 'kumulatif, semua periode' },
        { label: 'Total aset', value: formatRupiah(core.sheet.totalAset), detail: 'neraca kumulatif' },
        { label: 'Jurnal periode', value: core.periodCount, detail: `${core.journalCount} jurnal seluruhnya` },
      ]} />
      <div className="rounded-2xl bg-linear-to-r from-slate-900 to-blue-950 p-4 text-white shadow-lg shadow-slate-900/10">
        <p className="text-xs text-blue-200">Arus kas bersih · {periodLabel}</p>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-2xl font-bold tabular-nums">{formatRupiah(core.flow.net)}</p>
          <Link to="/reports/cash-flow" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-200 hover:text-white">Detail arus kas <FiArrowRight aria-hidden /></Link>
        </div>
        <p className="mt-2 text-xs text-slate-300">Masuk {formatRupiah(core.flow.totalMasuk)} · Keluar {formatRupiah(core.flow.totalKeluar)}</p>
      </div>
      <Workspace aside={<div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Posisi neraca</h3>
        <div className="space-y-3 text-sm">
          {[['Aset', core.sheet.totalAset], ['Kewajiban', core.sheet.totalKewajiban], ['Ekuitas + laba berjalan', core.sheet.totalEkuitas]].map(([label, value]) => <div key={label} className="flex justify-between gap-2 border-b border-slate-100 pb-2 last:border-0"><span className="text-slate-500">{label}</span><strong className="text-right tabular-nums">{formatRupiah(value)}</strong></div>)}
        </div>
        <p className={`mt-3 rounded-lg px-2 py-1 text-xs font-semibold ${core.sheet.balanced ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{core.sheet.balanced ? '✓ Neraca seimbang' : '⚠ Periksa keseimbangan neraca'}</p>
        <Link to="/reports" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">Semua laporan <FiArrowRight aria-hidden /></Link>
      </div>}>
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900">Pemasukan vs pengeluaran</h3>
          <p className="mb-2 text-xs text-slate-500">Enam bulan terakhir · seluruh jurnal</p>
          <Suspense fallback={<Skeleton className="h-60 rounded-xl" />}><MonthlyChart data={core.series} /></Suspense>
        </div>
        <div className="mt-3 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900">Komposisi beban</h3>
          <p className="mb-2 text-xs text-slate-500">{periodLabel}</p>
          <Suspense fallback={<Skeleton className="h-44 rounded-xl" />}><ExpenseDonut data={core.expenses} /></Suspense>
        </div>
      </Workspace>
    </>}
  </StatsSection>
}


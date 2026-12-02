/**
 * Halaman utama (atas → bawah):
 *   1. Hero berbackground (potongan 16:9) + sapaan & tanggal
 *   2. Kartu Saldo Kas — menjembatani hero dan area putih (setengah menumpang)
 *   3. Menu Cepat — grid 2 baris geser horizontal (18 ikon + Semua/Atur)
 *   4. Ringkasan — chart batang 6 bulan + donat komposisi pengeluaran (tanpa kotak)
 *   5. Transaksi terbaru
 */
import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router'
import { MotionConfig, motion } from 'motion/react'
import { FiAlertCircle } from 'react-icons/fi'
import heroImage from '../../assets/backgrounds/dashboard-hero.jpg'
import SaldoKasCard from '../../components/molecules/SaldoKasCard.jsx'
import JournalRowItem from '../../components/molecules/JournalRowItem.jsx'
import EmptyState from '../../components/molecules/EmptyState.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import Button from '../../components/atoms/Button.jsx'
import QuickActions from '../../components/organisms/QuickActions.jsx'
import { useLicense } from '../../hooks/useLicense.js'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { showToast } from '../../hooks/useToast.js'
import { journalService } from '../../services/journalService.js'
import { formatDate } from '../../utils/formatters.js'
import {
  cashFlowInRange,
  cashSummary,
  expenseBreakdown,
  latestMonth,
  monthBounds,
  monthShortLabel,
  monthlySeries,
} from '../../utils/reporting.js'

// Chart (recharts) di-load terpisah agar tidak membebani bundle awal.
const MonthlyChart = lazy(() => import('../../components/organisms/MonthlyChart.jsx'))
const ExpenseDonut = lazy(() => import('../../components/organisms/ExpenseDonut.jsx'))

const RECENT_COUNT = 3

/** Animasi masuk tiap seksi (fade + geser ke atas). */
const enter = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 } }
const easeOut = { duration: 0.35, ease: 'easeOut' }

function greetingFor(date) {
  const hour = date.getHours()
  if (hour < 11) return 'Selamat pagi'
  if (hour < 15) return 'Selamat siang'
  if (hour < 18) return 'Selamat sore'
  return 'Selamat malam'
}

function SaldoCardSkeleton() {
  return (
    <div
      aria-busy="true"
      className="rounded-2xl bg-white p-5 shadow-xl shadow-slate-900/10 ring-1 ring-slate-200/60"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 space-y-3">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-6 w-40 rounded-full" />
        </div>
        <Skeleton className="h-16 w-16 rounded-2xl" />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    </div>
  )
}

function RowsSkeleton({ count }) {
  return (
    <ul
      aria-busy="true"
      className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="flex items-center gap-3 px-4 py-3">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-4 w-20" />
        </li>
      ))}
    </ul>
  )
}

/** Judul seksi chart — tanpa kotak/border. */
function SectionTitle({ title, subtitle }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-xs text-slate-500">{subtitle}</p>
    </div>
  )
}

export default function DashboardPage() {
  const { status: license } = useLicense()
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const { data, isLoading, error, refresh } = useAsyncData(() => journalService.listJournals())

  function showUnavailable(action) {
    showToast(`${action.label} segera hadir`)
  }

  const journals = data ?? []
  const { kas, bank } = cashSummary(journals)
  const month = latestMonth(journals)
  const bounds = month ? monthBounds(month) : null
  const netFlow = bounds ? cashFlowInRange(journals, bounds.start, bounds.end).net : 0
  const periodLabel = month ? monthShortLabel(month) : 'bulan ini'
  const series = monthlySeries(journals, 6)
  const expenses = expenseBreakdown(journals)
  const recent = journals.slice(0, RECENT_COUNT)
  const today = new Date()

  return (
    <MotionConfig reducedMotion="user">
      {license?.is_expiring_soon && !bannerDismissed && <div role="status" className="flex items-center justify-between gap-3 rounded-xl bg-amber-100 p-3 text-sm text-amber-950"><span>Lisensi berakhir dalam {license.days_remaining} hari. <Link className="font-bold underline" to="/settings">Perpanjang sekarang</Link></span><button type="button" aria-label="Tutup pengingat" onClick={() => setBannerDismissed(true)}>✕</button></div>}
      {/* 1 + 2. Hero & kartu saldo — full-bleed (menutupi padding <main>) */}
      <div className="-mx-4 -mt-5">
        <div className="relative h-56 overflow-hidden">
          <img
            src={heroImage}
            alt=""
            aria-hidden
            draggable={false}
            className="h-full w-full object-cover object-left-top"
          />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-linear-to-t from-white/80 via-white/30 to-transparent px-4 pt-12 pb-16">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">{formatDate(today)}</p>
              <h1 className="truncate text-lg font-bold text-slate-900">
                {greetingFor(today)}, Pengguna 👋
              </h1>
            </div>
          </div>
        </div>

        {/* Kartu saldo menjembatani hero & area putih */}
        <div data-tour="dashboard-balance" className="relative z-10 -mt-14 px-4">
          <motion.div {...enter} transition={easeOut}>
            {error ? (
              <EmptyState
                icon={FiAlertCircle}
                title="Gagal memuat data"
                description={error.message}
                action={<Button onClick={refresh}>Coba lagi</Button>}
              />
            ) : isLoading ? (
              <SaldoCardSkeleton />
            ) : (
              <SaldoKasCard kas={kas} bank={bank} netFlow={netFlow} periodLabel={periodLabel} />
            )}
          </motion.div>
        </div>
      </div>

      {/* 3. Menu cepat */}
      <motion.div data-tour="quick-actions" {...enter} transition={{ ...easeOut, delay: 0.08 }} className="mt-6">
        <QuickActions onUnavailable={showUnavailable} />
      </motion.div>

      {/* 4. Ringkasan — chart langsung di atas latar, tanpa kotak */}
      <motion.div {...enter} transition={{ ...easeOut, delay: 0.16 }} className="mt-6 space-y-6">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold">Ringkasan</h2>
          <Link to="/reports" className="text-xs font-medium text-blue-600 hover:underline">
            Lihat laporan
          </Link>
        </div>

        <section aria-label="Pemasukan vs pengeluaran per bulan">
          <SectionTitle title="Pemasukan vs Pengeluaran" subtitle="6 bulan terakhir" />
          {isLoading ? (
            <Skeleton className="h-56 w-full rounded-xl" />
          ) : (
            <Suspense fallback={<Skeleton className="h-56 w-full rounded-xl" />}>
              <MonthlyChart data={series} />
            </Suspense>
          )}
        </section>

        <section aria-label="Komposisi pengeluaran">
          <SectionTitle title="Komposisi Pengeluaran" subtitle="Berdasarkan akun beban" />
          {isLoading ? (
            <Skeleton className="h-40 w-full rounded-xl" />
          ) : (
            <Suspense fallback={<Skeleton className="h-40 w-full rounded-xl" />}>
              <ExpenseDonut data={expenses} />
            </Suspense>
          )}
        </section>
      </motion.div>

      {/* 5. Transaksi terbaru */}
      <motion.div {...enter} transition={{ ...easeOut, delay: 0.24 }} className="mt-6">
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold">Transaksi Terbaru</h2>
          <Link to="/journal" className="text-xs font-medium text-blue-600 hover:underline">
            Lihat semua
          </Link>
        </div>

        {isLoading ? (
          <RowsSkeleton count={RECENT_COUNT} />
        ) : recent.length > 0 ? (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {recent.map((journal) => (
              <JournalRowItem key={journal.id} journal={journal} />
            ))}
          </ul>
        ) : (
          <EmptyState title="Belum ada transaksi" description="Jurnal yang dicatat akan tampil di sini." />
        )}
      </motion.div>
    </MotionConfig>
  )
}

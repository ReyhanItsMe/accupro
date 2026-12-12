/** Blok presentasi untuk halaman Statistik: wrapper bagian dengan state (memuat, kosong, error, parsial), bilah, garis waktu, peta panas, perhatian, dan tabel. */
import { lazy, Suspense } from 'react'
import { Link } from 'react-router'
import { FiAlertCircle, FiAlertTriangle, FiArrowRight, FiCheckCircle, FiInfo, FiRefreshCw } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import { formatRupiah } from '../../utils/formatters.js'

export const StatsChart = lazy(() => import('../../components/organisms/StatsChart.jsx'))

export function ChartBox({ children, height = 220 }) {
  return <Suspense fallback={<Skeleton className="w-full rounded-xl" style={{ height }} />}>{children}</Suspense>
}

const SOURCE_LABEL = {
  shopReport: 'laporan kasir', shopSales: 'penjualan', shopShifts: 'shift', shopProducts: 'produk', shopCustomers: 'pelanggan',
  openItems: 'piutang/utang', inventory: 'persediaan', assets: 'aset tetap', employees: 'karyawan', payroll: 'riwayat gaji',
  umkm: 'omzet UMKM', budget: 'anggaran', equity: 'perubahan modal', bank: 'bank', trash: 'tempat sampah',
  storage: 'penyimpanan', costing: 'pembagian keuntungan', journals: 'jurnal', accounts: 'akun', records: 'catatan', reminder: 'pengingat',
}

/**
 * Wrapper bagian. status: 'loading' | 'ok' | 'partial' | 'error' | 'unavailable'.
 * empty: bila true dan status ok, tampilkan emptyText.
 */
export function StatsSection({ id, title, description, status = 'ok', error, failed = [], onRetry, empty = false, emptyText = 'Belum ada data.', action, children }) {
  return <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-28 space-y-3">
    <div className="flex flex-wrap items-end justify-between gap-2 px-1">
      <div className="min-w-0">
        <h2 id={`${id}-title`} className="text-base font-bold text-slate-900">{title}</h2>
        {description && <p className="text-xs text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
    {status === 'loading' && <div aria-busy="true" className="space-y-3"><Skeleton className="h-24 w-full rounded-2xl" /><Skeleton className="h-40 w-full rounded-2xl" /></div>}
    {status === 'unavailable' && <div className="flex items-start gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
      <FiInfo className="mt-0.5 shrink-0 text-slate-400" aria-hidden /><p>Bagian ini butuh aplikasi AccuPro yang berjalan, sehingga tidak tersedia dalam mode uji.</p>
    </div>}
    {status === 'error' && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
      <span className="flex min-w-0 items-start gap-2"><FiAlertCircle className="mt-0.5 shrink-0" aria-hidden /><span className="min-w-0 break-words">Gagal memuat bagian ini{error?.message ? `: ${error.message}` : '.'}</span></span>
      {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}><FiRefreshCw aria-hidden /> Coba lagi</Button>}
    </div>}
    {status === 'partial' && failed.length > 0 && <p role="status" className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
      <FiAlertTriangle className="mt-0.5 shrink-0" aria-hidden /><span>Sebagian data belum termuat: {failed.map(k => SOURCE_LABEL[k] ?? k).join(', ')}. Angka di bawah hanya dari yang berhasil.</span>
    </p>}
    {(status === 'ok' || status === 'partial') && empty && <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-500">{emptyText}</p>}
    {(status === 'ok' || status === 'partial') && !empty && children}
  </section>
}

/** Bilah horizontal: label, nilai, dan lebar relatif terhadap nilai terbesar. */
export function HBars({ items = [], format = formatRupiah, tone = 'bg-blue-500', detail }) {
  const max = Math.max(1, ...items.map(item => Math.abs(item.value ?? 0)))
  return <ul className="space-y-2.5">
    {items.map(item => {
      const pct = Math.max(2, Math.round((Math.abs(item.value ?? 0) / max) * 100))
      return <li key={item.label} className="min-w-0 space-y-1">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="min-w-0 truncate font-medium text-slate-800">{item.label}</span>
          <span className="shrink-0 font-semibold text-slate-900 tabular-nums">{format(item.value)}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="presentation">
          <div className={`h-full rounded-full ${item.tone ?? tone} transition-[width] duration-500`} style={{ width: `${pct}%` }} />
        </div>
        {(item.sub || detail) && <p className="text-[11px] text-slate-500">{item.sub ?? detail?.(item)}</p>}
      </li>
    })}
  </ul>
}

/** Bilah persentase (0-100). Dipakai untuk penyusutan, batas omzet, dan rasio. */
export function Meter({ value = 0, tone = 'bg-blue-500', label }) {
  const pct = Math.max(0, Math.min(100, value))
  return <div className="space-y-1">
    {label && <div className="flex justify-between text-xs text-slate-600"><span>{label}</span><span className="font-semibold text-slate-900 tabular-nums">{Number.isFinite(value) ? `${value}%` : '-'}</span></div>}
    <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
      <div className={`h-full rounded-full ${tone} transition-[width] duration-500`} style={{ width: `${pct}%` }} />
    </div>
  </div>
}

const TONE_DOT = { blue: 'bg-blue-500', emerald: 'bg-emerald-500', rose: 'bg-rose-500', amber: 'bg-amber-500', violet: 'bg-violet-500', slate: 'bg-slate-400' }

/** Garis waktu: kejadian terbaru di atas. */
export function Timeline({ items = [], formatValue = formatRupiah }) {
  return <ol className="relative space-y-3 border-l border-slate-200 pl-5">
    {items.map((item, index) => <li key={`${item.kind}-${item.at}-${index}`} className="relative min-w-0">
      <span className={`absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full ring-4 ring-white ${TONE_DOT[item.tone] ?? TONE_DOT.slate}`} aria-hidden />
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p className="min-w-0 truncate text-sm font-semibold text-slate-900">{item.title}</p>
        {item.amount ? <p className="shrink-0 text-sm font-semibold text-slate-800 tabular-nums">{formatValue(item.amount)}</p> : null}
      </div>
      <p className="text-xs text-slate-500">{item.kind} · {item.when}</p>
    </li>)}
  </ol>
}

/** Peta panas aktivitas: satu kotak per hari. Intensitas mengikuti jumlah jurnal. */
export function Heatmap({ cells = [], busiest = 0 }) {
  const levels = ['bg-slate-100', 'bg-blue-200', 'bg-blue-400', 'bg-blue-600']
  const level = count => {
    if (count <= 0) return levels[0]
    if (busiest <= 1) return levels[3]
    const ratio = count / busiest
    if (ratio > 0.66) return levels[3]
    if (ratio > 0.33) return levels[2]
    return levels[1]
  }
  return <div className="space-y-2">
    <div className="grid grid-cols-[repeat(12,minmax(0,1fr))] gap-1 sm:grid-cols-[repeat(21,minmax(0,1fr))]" role="img" aria-label="Peta aktivitas jurnal 12 minggu terakhir">
      {cells.map(cell => <span key={cell.date} title={`${cell.date}: ${cell.count} jurnal`} className={`aspect-square rounded-[4px] ${level(cell.count)}`} />)}
    </div>
    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
      <span>Sedikit</span>{levels.map(c => <span key={c} className={`h-2.5 w-2.5 rounded-[3px] ${c}`} aria-hidden />)}<span>Banyak</span>
    </div>
  </div>
}

/** Daftar perhatian: diurutkan sesuai urutan dari buildAlerts. */
export function AlertList({ alerts = [] }) {
  if (alerts.length === 0) {
    return <div className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-800">
      <FiCheckCircle className="shrink-0" aria-hidden /><p>Tidak ada hal mendesak dari data yang termuat.</p>
    </div>
  }
  const tone = {
    danger: { box: 'border-red-100 bg-red-50/70', icon: 'text-red-600', Icon: FiAlertCircle },
    warning: { box: 'border-amber-100 bg-amber-50/70', icon: 'text-amber-600', Icon: FiAlertTriangle },
    info: { box: 'border-blue-100 bg-blue-50/60', icon: 'text-blue-600', Icon: FiInfo },
  }
  return <ul className="space-y-2" aria-label="Perhatian">
    {alerts.map(alert => {
      const style = tone[alert.tone] ?? tone.info
      const Icon = style.Icon
      return <li key={alert.id}>
        <Link to={alert.to} className={`group flex min-w-0 items-start gap-3 rounded-2xl border p-3.5 transition-[background-color,transform] duration-200 hover:-translate-y-px hover:bg-white focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none ${style.box}`}>
          <Icon className={`mt-0.5 shrink-0 ${style.icon}`} aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-900">{alert.title}</span>
            <span className="block text-xs text-slate-600">{alert.detail}</span>
          </span>
          <FiArrowRight className="mt-1 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      </li>
    })}
  </ul>
}

/** Tabel ringkas yang bisa digulir mendatar di layar kecil. */
export function DataTable({ columns, rows, caption }) {
  return <div className="-mx-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
    <table className="w-full min-w-[28rem] text-left text-sm">
      {caption && <caption className="sr-only">{caption}</caption>}
      <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
        <tr>{columns.map(col => <th key={col.key} scope="col" className={`px-3 py-2.5 ${col.right ? 'text-right' : ''}`}>{col.label}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((row, index) => <tr key={row.id ?? index} className="transition-colors hover:bg-slate-50">
          {columns.map(col => <td key={col.key} className={`px-3 py-2.5 align-top ${col.right ? 'text-right tabular-nums' : ''} ${col.strong ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{row[col.key]}</td>)}
        </tr>)}
      </tbody>
    </table>
  </div>
}

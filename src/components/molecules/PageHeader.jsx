/** Kepala halaman konsisten: kartu sorotan memakai tiga wallpaper bersama per kelompok modul. */
import financeWallpaper from '../../assets/backgrounds/finance-wallpaper.webp'
import ledgerWallpaper from '../../assets/backgrounds/dashboard-hero.jpg'
import operationsWallpaper from '../../assets/backgrounds/operations-wallpaper.webp'

const WALLPAPERS = {
  finance: financeWallpaper,
  ledger: ledgerWallpaper,
  operations: operationsWallpaper,
}

const LEDGER_EYEBROWS = new Set([
  'Akhir periode', 'Buku besar', 'Bagan akun', 'Pembukuan', 'Laporan',
  'Laporan keuangan', 'Wawasan keuangan', 'Perencanaan', 'Pusat wawasan',
])
const OPERATIONS_EYEBROWS = new Set([
  'Aset tetap', 'Administrasi', 'Administrasi terhubung', 'Agenda keuangan',
  'Dokumen transaksi', 'Kas & bank', 'Toko', 'Operasional', 'Pajak',
  'Pengelolaan kas', 'Persediaan', 'Portabilitas data', 'Tools · kurs',
])

function resolveWallpaper(eyebrow, variant) {
  if (variant && WALLPAPERS[variant]) return WALLPAPERS[variant]
  if (LEDGER_EYEBROWS.has(eyebrow)) return WALLPAPERS.ledger
  if (OPERATIONS_EYEBROWS.has(eyebrow)) return WALLPAPERS.operations
  return WALLPAPERS.finance
}

/** `banner` memakai gambar khusus halaman (WebP) dan menggantikan wallpaper bersama. */
export default function PageHeader({ title, subtitle, action, eyebrow, art = false, artVariant, banner, className = '', dataTour }) {
  const wallpaper = banner ?? resolveWallpaper(eyebrow, artVariant)
  return <header data-tour={dataTour} className={`relative isolate flex min-w-0 items-start justify-between gap-3 overflow-hidden rounded-[1.6rem] border border-blue-100/80 p-5 shadow-sm shadow-blue-900/5 sm:p-6 ${art ? 'min-h-40' : 'bg-linear-to-br from-white via-white to-blue-50/75'} ${className}`}>
    {art && <><img src={wallpaper} alt="" aria-hidden="true" draggable={false} className="absolute inset-0 -z-20 h-full w-full object-cover object-[center_35%]" /><div className="absolute inset-0 -z-10 bg-linear-to-r from-white/95 via-white/80 to-white/35" /></>}
    {!art && <span aria-hidden="true" className="pointer-events-none absolute -top-16 -right-12 -z-10 h-40 w-40 rounded-full bg-blue-100/45 blur-2xl" />}
    <div className="min-w-0 max-w-lg self-end">
      <p className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-white/70 px-2.5 py-1 text-[10px] font-bold tracking-[0.13em] text-blue-700 uppercase"><span className="h-1.5 w-1.5 rounded-full bg-blue-500" /> {eyebrow || 'AccuPro workspace'}</p>
      <h1 className="text-xl font-bold leading-tight tracking-tight text-slate-900 sm:text-2xl">{title}</h1>
      {subtitle && <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600 sm:text-sm">{subtitle}</p>}
    </div>
    {action && <div className="relative z-10 shrink-0 self-end">{action}</div>}
  </header>
}

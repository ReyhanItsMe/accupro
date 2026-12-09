import { Link } from 'react-router'
import { FiLock, FiShield, FiCheckCircle, FiTag, FiArrowRight } from 'react-icons/fi'
import { useLicense } from '../../hooks/useLicense.js'
import LicenseActivation from '../../components/license/LicenseActivation.jsx'
import logoHorizontal from '../../assets/logo/accupro-logo-horizontal.webp'
import wallpaper from '../../assets/backgrounds/finance-wallpaper.webp'
import { pricePlans, formatPrice } from '../../config/pricing.js'

export default function PaidGate() {
  const { status } = useLicense()

  return <div className="relative min-h-dvh overflow-hidden bg-[#f8faff] text-slate-900">
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-20 h-96 bg-[radial-gradient(ellipse_at_15%_10%,rgba(191,219,254,.4),transparent_60%),radial-gradient(ellipse_at_90%_65%,rgba(224,231,255,.5),transparent_55%)]" />

    <header className="relative z-10 border-b border-slate-200/70 bg-white/90 pt-[var(--app-safe-top)] backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between gap-3 px-4">
        <img src={logoHorizontal} alt="AccuPro" width={640} height={141} draggable={false} className="h-9 w-auto select-none" />
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-[11px] font-semibold text-blue-700"><FiShield aria-hidden /> Offline</span>
      </div>
    </header>

    <main className="relative mx-auto w-full max-w-3xl px-4 pt-5 pb-[calc(2.5rem+var(--app-safe-bottom))]">
      <section className="relative isolate overflow-hidden rounded-[1.6rem] border border-blue-100/80 p-5 shadow-sm shadow-blue-900/5 sm:p-7">
        <img src={wallpaper} alt="" aria-hidden="true" draggable={false} className="absolute inset-0 -z-20 h-full w-full object-cover object-[center_35%]" />
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-white/95 via-white/85 to-white/35" />
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-white/80 px-3 py-1 text-[10px] font-bold tracking-[.12em] text-blue-700 uppercase"><span className="h-1.5 w-1.5 rounded-full bg-blue-500" /> Akses bulanan AccuPro</span>
        <h1 className="mt-5 max-w-md text-2xl leading-tight font-bold tracking-tight text-slate-900 sm:text-3xl">Pembukuan Anda, tetap di tangan Anda.</h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">Aktifkan lisensi perangkat untuk kembali ke jurnal, buku besar, dan laporan Anda.</p>
        <div className="mt-5 inline-flex items-center gap-2 rounded-xl border border-blue-100 bg-white/85 px-3 py-2 text-xs font-medium text-blue-800"><FiCheckCircle className="shrink-0 text-blue-600" aria-hidden /> Data keuangan tetap tersimpan meski lisensi berakhir.</div>
      </section>

      <Link to="/pricelist" className="mx-auto mt-4 flex max-w-2xl items-center gap-3 rounded-2xl border border-blue-100 bg-white px-4 py-3.5 text-blue-700 shadow-sm shadow-blue-900/5 transition hover:bg-blue-50 active:scale-[.99]">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50"><FiTag className="h-5 w-5" aria-hidden /></span>
        <span className="min-w-0 flex-1"><strong className="block text-sm">Lihat harga & pilihan paket</strong><span className="block text-xs text-slate-500">Mulai dari {formatPrice(pricePlans[0].price)} / 30 hari</span></span>
        <FiArrowRight className="shrink-0" aria-hidden />
      </Link>

      <section className="mx-auto mt-4 max-w-2xl rounded-[1.6rem] border border-slate-200 bg-white p-5 shadow-sm shadow-blue-900/5 sm:p-7" aria-label="Aktivasi lisensi">
        <div className="mb-6 flex items-start gap-3 border-b border-slate-100 pb-5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-700"><FiLock className="h-5 w-5" aria-hidden /></span>
          <div><h2 className="text-lg font-bold tracking-tight">Aktivasi lisensi</h2><p className="mt-0.5 text-sm text-slate-500">Salin Device ID, hubungi admin, lalu tempel token yang diberikan.</p></div>
        </div>
        <LicenseActivation />
      </section>

      {status?.status === 'CLOCK_TAMPERED' && <p role="alert" className="mx-auto mt-4 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Jam perangkat mundur lebih dari 5 menit. Perbaiki tanggal dan waktu untuk melanjutkan.</p>}
      <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-slate-500"><FiShield aria-hidden /> Verifikasi lisensi offline · Tanpa akun online</p>
    </main>
  </div>
}

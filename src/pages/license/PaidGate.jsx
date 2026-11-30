import { useLicense } from '../../hooks/useLicense.js'
import LicenseActivation from '../../components/license/LicenseActivation.jsx'
export default function PaidGate() {
  const { status } = useLicense()
  return <main className="min-h-dvh bg-[#101b20] px-5 pt-[calc(2.5rem+var(--app-safe-top))] pb-12 text-white">
    <div className="mx-auto max-w-xl"><header className="flex items-center justify-between border-b border-white/25 pb-4 text-xs font-bold tracking-[.24em]"><span>ACCUPRO<span className="text-lime-300">.</span></span><span className="text-slate-400">OFFLINE / 2026</span></header>
      <div className="grid grid-cols-[3rem_1fr] gap-4 pt-10"><span className="border-t border-lime-300 pt-2 font-mono text-xs text-lime-300">AP/01</span><div><p className="text-xs tracking-[.24em] text-lime-300 uppercase">Akses bulanan</p><h1 className="mt-4 text-4xl leading-tight font-semibold tracking-tight">Pembukuan Anda,<br />tetap di tangan Anda.</h1><p className="mt-4 text-sm leading-6 text-slate-300">Aktifkan lisensi untuk membuka pembukuan lokal. Saat masa aktif habis, seluruh catatan tetap aman dan tidak dihapus.</p></div></div>
      <section className="mt-10 border-t border-white/25 pt-8"><LicenseActivation /></section>
      <footer className="mt-12 border-t border-white/15 pt-4 text-xs text-slate-500">01 — Data lokal · Verifikasi Ed25519 · Tanpa akun daring</footer>
      {status?.status === 'CLOCK_TAMPERED' && <p role="alert" className="mt-4 text-xs text-amber-200">Jam perangkat mundur lebih dari 5 menit. Perbaiki tanggal dan waktu untuk melanjutkan.</p>}
    </div>
  </main>
}

import { Link } from 'react-router'
import { FiArrowLeft, FiHelpCircle } from 'react-icons/fi'
import Button from '../components/atoms/Button.jsx'
import wallpaper from '../assets/backgrounds/finance-wallpaper.webp'

/** Halaman 404 di luar AppShell; tetap selaras dengan visual aplikasi. */
export default function NotFoundPage() {
  return <main className="reveal relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#f3f7ff] px-4 pt-[calc(2.5rem+var(--app-safe-top))] pb-[calc(2.5rem+var(--app-safe-bottom))] text-center">
    <div className="absolute inset-0 bg-cover bg-center opacity-25" style={{ backgroundImage: `url(${wallpaper})` }} aria-hidden="true" />
    <div className="relative w-full max-w-md rounded-[2rem] border border-white/90 bg-white/90 p-8 shadow-2xl shadow-blue-950/10 backdrop-blur animate-fade-up">
      <p className="text-7xl font-extrabold tracking-tighter text-blue-600">404</p>
      <h1 className="mt-2 text-xl font-bold">Halaman tidak ditemukan</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">Alamat ini belum tersedia atau sudah dipindahkan. Kembali ke beranda atau cari panduan di Bantuan.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2"><Button as={Link} to="/"><FiArrowLeft aria-hidden /> Beranda</Button><Button as={Link} to="/help" variant="secondary"><FiHelpCircle aria-hidden /> Bantuan</Button></div>
    </div>
  </main>
}

/** Login demo (bukan autentikasi Google/Email/OTP nyata). */
import { useLocation, useNavigate } from 'react-router'
import { FcGoogle } from 'react-icons/fc'
import { FiMail, FiSmartphone, FiLock, FiArrowRight } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import logo from '../../assets/logo/accupro-logo-horizontal.png'
import wallpaper from '../../assets/backgrounds/finance-wallpaper.webp'

export default function LoginPage() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from ?? '/'
  function handleDummySignIn(method) {
    signIn({ name: 'Pengguna Demo', method })
    navigate(from, { replace: true })
  }
  return <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#f3f7ff] px-4 pt-[calc(2rem+var(--app-safe-top))] pb-[calc(2rem+var(--app-safe-bottom))]">
    <span aria-hidden="true" className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-blue-200/50 blur-3xl" />
    <span aria-hidden="true" className="pointer-events-none absolute -right-32 -bottom-32 h-96 w-96 rounded-full bg-indigo-200/50 blur-3xl" />
    <div className="relative w-full max-w-md overflow-hidden rounded-[2rem] border border-white/80 bg-white shadow-2xl shadow-blue-950/10 animate-fade-up">
      <div className="relative h-44 overflow-hidden"><img src={wallpaper} alt="" aria-hidden="true" draggable={false} className="h-full w-full object-cover object-[center_25%]" /><div className="absolute inset-0 bg-linear-to-t from-white/70 via-white/15 to-transparent" /><span className="absolute top-5 right-5 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold text-blue-700 shadow-sm">ACCUPRO · DEMO</span></div>
      <div className="-mt-7 relative z-10 px-6 pb-7 sm:px-8">
        <div className="flex h-14 w-48 items-center justify-center rounded-2xl border border-slate-100 bg-white p-3 shadow-md"><img src={logo} alt="AccuPro" className="max-h-full max-w-full object-contain" draggable={false} /></div>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">Selamat datang kembali.</h1>
        <p className="mt-1 text-sm leading-relaxed text-slate-500">Kelola pembukuan dengan mudah, bahkan saat offline.</p>
        <div className="mt-6 space-y-2.5">
          <Button variant="secondary" size="lg" className="group w-full justify-between" onClick={() => handleDummySignIn('google')}><span className="flex items-center gap-3"><FcGoogle className="h-5 w-5" aria-hidden /> Lanjutkan dengan Google</span><FiArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden /></Button>
          <Button size="lg" className="group w-full justify-between" onClick={() => handleDummySignIn('email')}><span className="flex items-center gap-3"><FiMail className="h-5 w-5" aria-hidden /> Masuk dengan Email</span><FiArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden /></Button>
          <Button variant="secondary" size="lg" className="group w-full justify-between" onClick={() => handleDummySignIn('otp')}><span className="flex items-center gap-3"><FiSmartphone className="h-5 w-5" aria-hidden /> Masuk dengan OTP No. HP</span><FiArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden /></Button>
        </div>
        <p className="mt-5 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-800"><FiLock className="mt-0.5 shrink-0" aria-hidden /> Tombol login ini hanya membuat sesi demo lokal. Belum terhubung ke Google, email, OTP, atau server. Jangan masukkan data sensitif.</p>
      </div>
    </div>
  </main>
}

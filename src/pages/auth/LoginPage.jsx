/** Google-only Supabase OAuth; email & phone are visibly unavailable. */
import { useState } from 'react'
import { useLocation,useNavigate } from 'react-router'
import { FcGoogle } from 'react-icons/fc'
import { FiMail,FiSmartphone,FiLock,FiArrowRight } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { authConfigured,authService } from '../../services/authService.js'
import logo from '../../assets/logo/accupro-logo-horizontal.png'
import wallpaper from '../../assets/backgrounds/finance-wallpaper.webp'
export default function LoginPage(){
 const {signIn}=useAuth();const navigate=useNavigate();const location=useLocation();const requested=location.state?.from;const from=typeof requested==='string'&&requested.startsWith('/')&&!requested.startsWith('//')?requested:'/';
 const [busy,setBusy]=useState(false);const [error,setError]=useState(location.state?.authError??'');
 async function google(){setError('');setBusy(true);try{await authService.signInWithGoogle()}catch(e){setError(e.message||'Login Google gagal.')}finally{setBusy(false)}}
 return <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#f3f7ff] px-4 pt-[calc(2rem+var(--app-safe-top))] pb-[calc(2rem+var(--app-safe-bottom))]">
 <span aria-hidden="true" className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-blue-200/50 blur-3xl"/><span aria-hidden="true" className="pointer-events-none absolute -right-32 -bottom-32 h-96 w-96 rounded-full bg-indigo-200/50 blur-3xl"/>
 <div className="relative w-full max-w-md overflow-hidden rounded-[2rem] border border-white/80 bg-white shadow-2xl shadow-blue-950/10 animate-fade-up"><div className="relative h-36 overflow-hidden"><img src={wallpaper} alt="" aria-hidden="true" draggable={false} className="h-full w-full object-cover object-[center_25%]"/><div className="absolute inset-0 bg-linear-to-t from-white/70 via-white/15 to-transparent"/><span className="absolute top-5 right-5 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold text-blue-700 shadow-sm">ACCUPRO · {authConfigured?'GOOGLE':'DEMO'}</span></div>
 <div className="relative z-10 -mt-7 px-6 pb-7 sm:px-8"><div className="flex h-14 w-48 items-center justify-center rounded-2xl border border-slate-100 bg-white p-3 shadow-md"><img src={logo} alt="AccuPro" className="max-h-full max-w-full object-contain" draggable={false}/></div>
 <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">Selamat datang kembali.</h1><p className="mt-1 text-sm leading-relaxed text-slate-500">Masuk dengan akun Google kamu. Profil yang pernah diverifikasi tersimpan lokal untuk membuka aplikasi saat offline.</p>
 <div className="mt-6 space-y-2.5"><Button variant="secondary" size="lg" disabled={!authConfigured||busy} className="w-full justify-between" onClick={() => void google()}><span className="flex items-center gap-3"><FcGoogle className="h-5 w-5" aria-hidden/> {busy?'Membuka Google…':'Lanjutkan dengan Google'}</span><FiArrowRight className="h-4 w-4" aria-hidden/></Button>
 {[{Icon:FiMail,label:'Masuk dengan Email'},{Icon:FiSmartphone,label:'Masuk dengan Nomor Telepon'}].map(({Icon,label})=><div key={label} className="flex h-12 items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 text-sm text-slate-500" aria-disabled="true"><span className="flex items-center gap-3"><Icon aria-hidden/>{label}</span><span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800">Coming Soon</span></div>)}
 </div>
 {!authConfigured&&<div className="mt-4 space-y-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900"><p>Supabase belum dikonfigurasi. Google sungguhan belum dapat diuji; baca AUTH_SETUP.md. Mode berikut hanya untuk pengembangan lokal, bukan autentikasi.</p><Button size="sm" onClick={() => {signIn({name:'Pengguna Demo'});navigate(from,{replace:true})}}>Lanjut sebagai Demo</Button></div>}
 {error&&<p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
 <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-slate-500"><FiLock className="mt-0.5 shrink-0" aria-hidden/> Profil offline bersifat data lokal, bukan verifikasi server. API SQLite belum mengisolasi data per pengguna atau memvalidasi token; jangan masukkan data sensitif.</p>
 </div></div></main>
}

import { useEffect,useState } from 'react'
import { useNavigate } from 'react-router'
import Button from '../../components/atoms/Button.jsx'
import { authService } from '../../services/authService.js'
import { useAuth } from '../../hooks/useAuth.js'
/** React StrictMode replays effects; preserve URL and exchange PKCE code once. */
export default function AuthCallbackPage(){
 const navigate=useNavigate();const {refresh}=useAuth();const [callbackUrl]=useState(()=>window.location.href);const [error,setError]=useState('');
 useEffect(()=>{let live=true;window.history.replaceState({},'', '/auth/callback');authService.processRedirect(callbackUrl).then(async()=>{if(!live)return;await refresh();if(live)navigate('/',{replace:true})}).catch(e=>{if(live)setError(e.message||'Tautan Google tidak valid.');});return()=>{live=false}},[callbackUrl,navigate,refresh]);
 return <main className="grid min-h-dvh place-items-center bg-slate-50 p-6"><div className="w-full max-w-md space-y-4 rounded-2xl border bg-white p-6 shadow-sm"><h1 className="text-xl font-bold">Verifikasi Google AccuPro</h1>{error?<><p role="alert" className="text-sm text-red-700">{error}</p><Button variant="secondary" onClick={()=>navigate('/login',{replace:true})}>Kembali ke halaman masuk</Button></>:<p role="status" className="text-sm text-slate-600">Menukar kode OAuth dan menyimpan profil lokal…</p>}</div></main>
}

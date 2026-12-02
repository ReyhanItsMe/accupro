/** Supabase Google-only OAuth. SQLite stores profile metadata, NEVER a password/token. */
import { createClient } from '@supabase/supabase-js'
import { openUrl } from '@tauri-apps/plugin-opener'
import { isTauri, isRealBackend, callBackend } from './tauriBridge.js'
const url=import.meta.env?.VITE_SUPABASE_URL?.trim()
const key=import.meta.env?.VITE_SUPABASE_ANON_KEY?.trim()
export const authConfigured=Boolean(url&&key)
// Revoke use of v0.16 email-capable browser cache; existing users must sign in with Google again.
if (typeof localStorage !== 'undefined') { try { localStorage.removeItem('accupro.supabase.auth.v1') } catch { /* private storage */ } }
export const supabase=authConfigured?createClient(url,key,{auth:{flowType:'pkce',detectSessionInUrl:false,persistSession:true,autoRefreshToken:true,storageKey:'accupro.supabase.google.v2'}}):null
const LOGOUT_KEY='accupro.auth.offline-logout'
function client(){if(!supabase) throw new Error('Google OAuth belum dikonfigurasi. Lihat AUTH_SETUP.md.');return supabase}
export function authRedirectUrl(){if(isTauri()) return 'accupro://auth/callback';if(typeof window==='undefined')throw new Error('Redirect memerlukan browser.');return `${window.location.origin}/auth/callback`}
export function parseAuthCallback(raw){const uri=new URL(raw);const native=uri.protocol==='accupro:'&&uri.hostname==='auth'&&uri.pathname==='/callback';const web=uri.protocol==='http:'&&['localhost','127.0.0.1'].includes(uri.hostname)&&['5173','1420'].includes(uri.port)&&uri.pathname==='/auth/callback';if(!native&&!web)throw new Error('Alamat callback autentikasi tidak dikenal.');if(uri.searchParams.has('error'))throw new Error((uri.searchParams.get('error_description')||'Login ditolak.').slice(0,240));const code=uri.searchParams.get('code');if(!code||code.length>2048)throw new Error('Kode callback tidak valid.');return {code};}
export function publicProfile(user){if(!user?.id)return null;const providers=user.app_metadata?.providers??[];if(!providers.includes('google'))throw new Error('Akun ini tidak memakai Google. Email dan Nomor Telepon Coming Soon.');return {id:user.id,email:user.email??'',name:user.user_metadata?.full_name||user.user_metadata?.name||user.email?.split('@')[0]||'Pengguna',avatarUrl:user.user_metadata?.avatar_url??null,method:'google',provider:'google',offline:false}}
function localProfile(row){if(!row||row.provider!=='google')return null;return {id:row.user_id,email:row.email,name:row.full_name,avatarUrl:row.avatar_url,method:'google',provider:'google',offline:true}}
export function rejectComingSoon(provider){if(provider!=='google'){const error=new Error('AUTH_PROVIDER_COMING_SOON: Login via Email dan Nomor Telepon segera hadir (Coming Soon). Gunakan Google untuk masuk.');error.code='AUTH_PROVIDER_COMING_SOON';throw error}}
async function verifiedUser(){const {data,error}=await client().auth.getUser();if(error||!data.user)throw error||new Error('Sesi Google tidak valid.');return data.user}
async function saveVerified(user){const profile=publicProfile(user);if(isRealBackend())await callBackend('save_local_session',{user_id:profile.id,email:profile.email,full_name:profile.name,avatar_url:profile.avatarUrl,provider:'google'});localStorage.removeItem(LOGOUT_KEY);return profile}
const exchanges=new Map()
export const authService={
 async getVerifiedProfile(){return saveVerified(await verifiedUser())},
 async getOfflineProfile(){if(!isRealBackend()||localStorage.getItem(LOGOUT_KEY))return null;return localProfile(await callBackend('get_local_session'))},
 async signInWithGoogle(){const {data,error}=await client().auth.signInWithOAuth({provider:'google',options:{redirectTo:authRedirectUrl(),skipBrowserRedirect:true}});if(error)throw error;if(!data.url?.startsWith('https://'))throw new Error('URL OAuth tidak aman.');if(isTauri())await openUrl(data.url);else window.location.assign(data.url)},
 processRedirect(raw){if(!exchanges.has(raw))exchanges.set(raw,this.completeRedirect(raw));return exchanges.get(raw)},
 async completeRedirect(raw){const {code}=parseAuthCallback(raw);const {error}=await client().auth.exchangeCodeForSession(code);if(error)throw error;return {profile:await saveVerified(await verifiedUser())}},
 async updateName(name){await verifiedUser();const {error}=await client().auth.updateUser({data:{full_name:name.trim()}});if(error)throw error;return saveVerified(await verifiedUser())},
 async signOut(){localStorage.setItem(LOGOUT_KEY,'1');try{if(supabase){const {error}=await supabase.auth.signOut({scope:'local'});if(error)throw error}}finally{if(isRealBackend())await callBackend('clear_local_session')}},
 signInWithEmail(){rejectComingSoon('email')},signUpWithEmail(){rejectComingSoon('email')},sendEmailLink(){rejectComingSoon('email')},sendPasswordReset(){rejectComingSoon('email')},signInWithPhoneOtp(){rejectComingSoon('phone')},
}

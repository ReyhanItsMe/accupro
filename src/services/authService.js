/**
 * Integrasi Supabase Auth + simpan sesi ke SQLite lokal (via tauriBridge).
 *
 * STUB: kontrak fungsi sudah disiapkan, implementasi menyusul setelah:
 *  - project Supabase & URL callback deep-link ditentukan (lihat .env.example)
 *  - skema tabel sesi di SQLite (Rust) ditentukan
 */
import { createClient } from '@supabase/supabase-js'
import { callCommand } from './tauriBridge.js'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

/** Client Supabase — null bila .env belum diisi (mis. saat tes UI di browser). */
export const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null

function assertSupabase() {
  if (!supabase) {
    throw new Error(
      'Supabase belum dikonfigurasi. Salin .env.example menjadi .env lalu isi VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY.',
    )
  }
}

/** Simpan / baca / hapus sesi di SQLite lokal agar tetap bisa login saat offline. */
async function saveLocalSession(session) {
  return callCommand('save_session', { session }, () => undefined)
}

async function readLocalSession() {
  return callCommand('get_session', {}, () => null)
}

async function clearLocalSession() {
  return callCommand('clear_session', {}, () => undefined)
}

export const authService = {
  /** Login Google via OAuth + deep link (accupro://auth/callback?...). */
  async signInWithGoogle() {
    assertSupabase()
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { skipBrowserRedirect: true }, // browser dibuka lewat plugin-opener, hasil kembali via deep link
    })
    if (error) throw error
    return data // berisi URL OAuth yang harus dibuka di browser sistem
  },

  /** Login email + password. */
  async signInWithEmail(email, password) {
    assertSupabase()
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    await saveLocalSession(data.session)
    return data
  },

  /** Kirim OTP ke nomor HP (WhatsApp/SMS), lalu verifikasi. */
  async signInWithPhoneOtp(phone) {
    assertSupabase()
    const { data, error } = await supabase.auth.signInWithOtp({ phone })
    if (error) throw error
    return data
  },

  async verifyPhoneOtp(phone, token) {
    assertSupabase()
    const { data, error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' })
    if (error) throw error
    await saveLocalSession(data.session)
    return data
  },

  /** Sesi lokal (SQLite). Dipakai ProtectedRoute saat offline — tidak perlu internet. */
  async getLocalSession() {
    return readLocalSession()
  },

  /** Logout dari Supabase & hapus sesi lokal. */
  async signOut() {
    await clearLocalSession()
    if (supabase) await supabase.auth.signOut()
  },
}

export default authService

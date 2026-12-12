/**
 * Login Google Drive di browser (mode pengembangan) lewat Google Identity Services, token client.
 * Dipakai untuk mencoba cadangan Drive dari `npm run dev` sebelum build APK.
 *
 * Syarat: origin halaman (misalnya http://127.0.0.1:5173) harus terdaftar di "Asal JavaScript yang diotorisasi"
 * pada OAuth client Web di Google Cloud. Tanpa itu, jendela login gagal dengan pesan origin.
 */

export const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

let loading = null

/** Memuat skrip Google Identity Services sekali, lalu mengembalikan objek `google`. */
export function loadGoogleIdentity(doc = globalThis.document) {
  if (globalThis.google?.accounts?.oauth2) return Promise.resolve(globalThis.google)
  if (loading) return loading
  loading = new Promise((resolve, reject) => {
    const script = doc.createElement('script')
    script.src = GIS_SCRIPT_SRC
    script.async = true
    script.onload = () => {
      if (globalThis.google?.accounts?.oauth2) resolve(globalThis.google)
      else { loading = null; reject(new Error('Layanan login Google tidak termuat.')) }
    }
    script.onerror = () => { loading = null; reject(new Error('Gagal memuat layanan login Google. Periksa koneksi.')) }
    doc.head.append(script)
  })
  return loading
}

/**
 * Meminta access token untuk scope Drive. Harus dipanggil dari ketukan pengguna (popup).
 * google diinjeksi agar bisa diuji tanpa jaringan.
 */
export function requestWebDriveToken({ clientId, scope, google, onStatus } = {}) {
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope,
      callback: response => {
        if (response.error) reject(new Error(`Login Google ditolak (${response.error}).`))
        else resolve({ accessToken: response.access_token, expiresIn: Number(response.expires_in) || 3600 })
      },
      error_callback: error => {
        if (error?.type === 'popup_closed') reject(new Error('Login Google dibatalkan.'))
        else reject(new Error('Login Google gagal. Periksa origin halaman di Google Cloud (Asal JavaScript yang diotorisasi).'))
      },
    })
    onStatus?.('Membuka jendela login Google…')
    client.requestAccessToken({ prompt: '' })
  })
}

/** Bagian yang dipakai aplikasi: muat GIS lalu minta token. */
export async function requestWebToken({ clientId, scope, onStatus } = {}) {
  onStatus?.('Memuat layanan login Google…')
  const google = await loadGoogleIdentity()
  return requestWebDriveToken({ clientId, scope, google, onStatus })
}

/** Mencabut izin token di sisi Google (best effort). */
export function revokeWebToken(token) {
  try {
    globalThis.google?.accounts?.oauth2?.revoke?.(token, () => {})
  } catch {
    /* Tidak wajib: cache lokal sudah dihapus. */
  }
}

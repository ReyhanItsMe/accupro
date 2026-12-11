import { Capacitor, registerPlugin } from '@capacitor/core'

export const nativePlugin = registerPlugin('AccuProNative')
// Backend Go lokal dipakai oleh server dev (VITE_ACCUPRO_BACKEND=http) dan oleh build desktop (Electron).
const devServerEnabled = (import.meta.env?.DEV === true && import.meta.env?.VITE_ACCUPRO_BACKEND === 'http') || import.meta.env?.VITE_ACCUPRO_DESKTOP === '1'
// Browser calls same-origin; Vite proxies /api to the local Go dev server.
const DEV_URL = '/api/invoke'

export const isNative = () => Capacitor.isNativePlatform()
export const isRealBackend = () => isNative() || devServerEnabled

export async function httpCommand(command, args = {}, fetcher = fetch) {
  let response
  try {
    response = await fetcher(DEV_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cmd: command, args }),
    })
  } catch (error) {
    throw new Error('Layanan pembukuan belum terhubung. Coba lagi atau buka aplikasi AccuPro di Android.', { cause: error })
  }
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const error = new Error(body?.error ?? 'Permintaan belum berhasil. Periksa data lalu coba lagi.')
    error.code = body?.code ?? `HTTP_${response.status}`
    throw error
  }
  return body
}

export const callBackend = (command, payload = {}) => callCommand(command, { payload })

export async function callCommand(command, args = {}, fallback) {
  if (isNative()) {
    const response = await nativePlugin.invoke({ cmd: command, args: JSON.stringify(args) })
    return JSON.parse(response.result)
  }
  if (devServerEnabled) return httpCommand(command, args)
  if (typeof fallback === 'function') return fallback(args)
  throw new Error('Fitur ini belum tersedia di pratinjau. Buka aplikasi AccuPro di Android untuk melanjutkan.')
}

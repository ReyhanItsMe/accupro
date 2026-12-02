import { Capacitor, registerPlugin } from '@capacitor/core'

export const nativePlugin = registerPlugin('AccuProNative')
const devServerEnabled = import.meta.env?.DEV === true && import.meta.env?.VITE_ACCUPRO_BACKEND === 'http'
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
    throw new Error(`Backend Go di ${DEV_URL} tidak dapat dihubungi. Jalankan backend-go/cmd/dev_server. ${error.message}`, { cause: error })
  }
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const error = new Error(body?.error ?? `Backend Go HTTP ${response.status}`)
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
  throw new Error(`Perintah "${command}" membutuhkan Capacitor atau backend Go. Jalankan npm run dev dan Go dev_server.`)
}

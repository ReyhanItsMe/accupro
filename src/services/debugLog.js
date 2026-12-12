/**
 * Meneruskan console dan error JavaScript ke log native (Termux: nc 127.0.0.1 8765).
 * Aktif hanya bila APK debuggable. Build release tidak membuka port, jadi fungsi ini diam di sana.
 */
import { Capacitor } from '@capacitor/core'
import { nativePlugin } from './capacitorBridge.js'

const SECRET_PATTERNS = [
  [/Bearer\s+[A-Za-z0-9._-]+/g, 'Bearer ***'],
  [/("?(?:access_?token|id_?token|refresh_?token|password|pin|recovery_?code|kode_?pemulihan)"?\s*[:=]\s*)"?[^"\s,}&]+/gi, '$1***'],
]
const MAX_LINE = 2000

/** Menghapus token dan PIN sebelum dikirim, lalu memotong baris yang terlalu panjang. */
export function redactForLog(text) {
  let out = String(text)
  for (const [pattern, replacement] of SECRET_PATTERNS) out = out.replace(pattern, replacement)
  return out.length > MAX_LINE ? `${out.slice(0, MAX_LINE)}…` : out
}

/** Mengubah argumen console menjadi satu teks. Error ditulis lengkap dengan stack. */
export function formatLogArgs(args) {
  return args.map(arg => {
    if (arg instanceof Error) return `${arg.name}: ${arg.message}${arg.stack ? `\n${arg.stack}` : ''}`
    if (typeof arg === 'string') return arg
    try { return JSON.stringify(arg) ?? String(arg) } catch { return String(arg) }
  }).join(' ')
}

/** Memasang penyadap console. Mengembalikan false di browser, di build release, dan di iOS. */
export async function installDebugLog({ target = globalThis } = {}) {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return false
  let status
  try { status = await nativePlugin.debugStatus() } catch { return false }
  if (!status?.enabled) return false

  const send = (level, args) => {
    try {
      nativePlugin.debugLog({ level, message: redactForLog(formatLogArgs(args)) }).catch(() => {})
    } catch { /* Log debug tidak boleh membuat aplikasi gagal. */ }
  }
  for (const level of ['log', 'info', 'warn', 'error']) {
    const original = console[level].bind(console)
    console[level] = (...args) => {
      original(...args)
      send(level.toUpperCase(), args)
    }
  }
  target.addEventListener?.('error', event => send('UNCAUGHT', [event.error ?? event.message]))
  target.addEventListener?.('unhandledrejection', event => send('REJECTION', [event.reason]))
  send('INFO', [`JS siap. Halaman: ${target.location?.pathname ?? ''}`])
  return true
}

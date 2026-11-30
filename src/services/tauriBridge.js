/** One command contract, two transports: native invoke or Termux-only HTTP dev bridge. */
import { invoke } from '@tauri-apps/api/core'

// Keep detection explicit: no Tauri globals are present in Android Chrome.
export const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
const termuxMode = import.meta.env?.DEV === true && import.meta.env?.VITE_ACCUPRO_BACKEND === 'http'
export const isRealBackend = () => isTauri() || termuxMode
const DEV_URL = 'http://127.0.0.1:3030'

export async function httpCommand(command, payload = {}, fetcher = fetch) {
  let response
  try {
    response = await fetcher(`${DEV_URL}/api/${encodeURIComponent(command)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch (error) {
    throw new Error(`Backend Termux di ${DEV_URL} tidak dapat dihubungi. Jalankan cargo run --no-default-features --features dev-server --bin dev_server. ${error.message}`, { cause: error })
  }
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const error = new Error(body?.error ?? `Backend Termux mengembalikan HTTP ${response.status}.`)
    error.code = body?.code ?? `HTTP_${response.status}`
    throw error
  }
  return body
}

/** Shared adapter contract: payload object for both invoke and POST /api/<command>. */
export const callBackend = (command, payload = {}) => callCommand(command, { payload })

/** Tauri: real Rust/SQLite; Termux Vite: real Rust/SQLite; browser without Rust backend: fail closed. */
export async function callCommand(command, payload = {}, fallback) {
  if (isTauri()) return invoke(command, payload)
  if (termuxMode) return httpCommand(command, payload)
  if (typeof fallback === 'function') return fallback(payload)
  throw new Error(`Perintah "${command}" membutuhkan Tauri atau backend Termux. Jalankan npm run dev untuk uji HTTP.`)
}


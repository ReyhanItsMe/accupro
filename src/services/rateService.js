/** Kurs USD→IDR: penyedia publik dengan pembaruan berkala (bukan feed tick real-time).
 * Saat offline pakai cache yang disimpan secara lokal atau input manual; tidak mengarang kurs.
 */
import { RATE_KEY } from './backupService.js'

const ENDPOINT = 'https://open.er-api.com/v6/latest/USD'
export function readCachedRate() {
  try {
    const cache = JSON.parse(localStorage.getItem(RATE_KEY) ?? 'null')
    if (cache && Number.isFinite(cache.rate) && cache.rate > 0 && typeof cache.updatedAt === 'string') return cache
  } catch { /* cache tidak valid */ }
  return null
}

export async function fetchUsdIdrRate() {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(ENDPOINT, { signal: controller.signal, cache: 'no-store' })
    if (!response.ok) throw new Error('Layanan kurs tidak merespons.')
    const result = await response.json()
    const rate = result?.rates?.IDR
    if (result?.result !== 'success' || result?.base_code !== 'USD' || !Number.isFinite(rate) || rate <= 0) throw new Error('Data kurs tidak valid.')
    const snapshot = { rate, updatedAt: result.time_last_update_utc ?? new Date().toISOString(), fetchedAt: new Date().toISOString(), source: 'open.er-api.com' }
    try { localStorage.setItem(RATE_KEY, JSON.stringify(snapshot)) } catch { /* kurs tetap bisa dipakai tanpa cache */ }
    return snapshot
  } finally { clearTimeout(timeout) }
}

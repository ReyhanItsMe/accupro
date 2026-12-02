/** Preferensi frontend tersimpan per perangkat. Tidak menyimpan token, PIN, maupun kredensial. */
export const SETTINGS_KEY = 'accupro.settings.v1'
export const DEFAULT_SETTINGS = {
  business: { name: '', kind: 'usaha', address: '', phone: '', taxId: '', shopName: '', cashierLabel: '', receiptFooter: '', cashierMode: false },
  format: { symbol: 'Rp', decimals: '0', separators: 'id-ID' },
  fiscal: { startMonth: '1', openingDrafts: {} },
  autoBackup: { interval: 'daily' }, // pilihan tersimpan; penjadwalan/folder belum berjalan sebelum Rust
}

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null')
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_SETTINGS
    return {
      business: { ...DEFAULT_SETTINGS.business, ...(raw.business ?? {}) },
      format: { ...DEFAULT_SETTINGS.format, ...(raw.format ?? {}) },
      fiscal: { ...DEFAULT_SETTINGS.fiscal, ...(raw.fiscal ?? {}), openingDrafts: raw.fiscal?.openingDrafts ?? {} },
      autoBackup: { ...DEFAULT_SETTINGS.autoBackup, ...(raw.autoBackup ?? {}) },
    }
  } catch { return DEFAULT_SETTINGS }
}

let current = read()
const subscribers = new Set()
export function getSettings() { return current }
export function subscribeSettings(listener) { subscribers.add(listener); return () => subscribers.delete(listener) }
export function refreshSettings() { current = read(); subscribers.forEach(fn => fn()) }
export function updateSettings(patch) {
  const next = { ...current, ...patch }
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)) // propagate quota errors to caller
  current = next
  subscribers.forEach(fn => fn())
  return next
}

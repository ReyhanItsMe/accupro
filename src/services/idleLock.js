/** Kunci otomatis setelah diam. 0 berarti tidak pernah dikunci otomatis. */
export const IDLE_LOCK_OPTIONS = Object.freeze([0, 1, 5, 15, 30])
export const DEFAULT_IDLE_LOCK_MINUTES = 5
const IDLE_KEY = 'accupro.security.idle-lock-minutes.v1'

export function normalizeIdleMinutes(value) {
  const minutes = Number(value)
  return IDLE_LOCK_OPTIONS.includes(minutes) ? minutes : DEFAULT_IDLE_LOCK_MINUTES
}

export function readIdleLockMinutes(storage = globalThis.localStorage) {
  try {
    const raw = storage.getItem(IDLE_KEY)
    return raw === null ? DEFAULT_IDLE_LOCK_MINUTES : normalizeIdleMinutes(raw)
  } catch {
    return DEFAULT_IDLE_LOCK_MINUTES
  }
}

export function writeIdleLockMinutes(value, storage = globalThis.localStorage) {
  const minutes = normalizeIdleMinutes(value)
  storage.setItem(IDLE_KEY, String(minutes))
  return minutes
}

export function isIdle(lastActivityAt, now, minutes) {
  return minutes > 0 && now - lastActivityAt >= minutes * 60_000
}

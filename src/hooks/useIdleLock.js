import { useEffect } from 'react'
import { useSecurity, isSecurityBusy } from './useSecurity.js'
import { readIdleLockMinutes, isIdle } from '../services/idleLock.js'

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll']
const CHECK_EVERY_MS = 15_000

/** Mengunci aplikasi setelah tidak ada aktivitas. Tidak berjalan saat PIN belum dibuat atau saat biometrik/pemilih file sedang aktif. */
export function useIdleLock() {
  const { status, lock } = useSecurity()
  const active = Boolean(status?.configured && status?.unlocked)

  useEffect(() => {
    if (!active) return undefined
    let lastActivity = Date.now()
    const touch = () => { lastActivity = Date.now() }
    const timer = setInterval(() => {
      const minutes = readIdleLockMinutes()
      if (!minutes || isSecurityBusy() || document.hidden) return
      if (isIdle(lastActivity, Date.now(), minutes)) void lock().catch(() => {})
    }, CHECK_EVERY_MS)
    ACTIVITY_EVENTS.forEach(event => window.addEventListener(event, touch, { passive: true }))
    return () => {
      clearInterval(timer)
      ACTIVITY_EVENTS.forEach(event => window.removeEventListener(event, touch))
    }
  }, [active, lock])
}

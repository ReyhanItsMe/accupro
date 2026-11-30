import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { callBackend } from '../services/tauriBridge.js'

let snapshot = { ready: false, status: null, error: '' }
const listeners = new Set()
let inflight
function publish(next) { snapshot = { ...snapshot, ...next }; listeners.forEach(listener => listener()) }
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener) }
const current = () => snapshot

export async function refreshLicense() {
  if (inflight) return inflight
  inflight = callBackend('get_license_status').then(status => {
    publish({ ready: true, status, error: '' }); return status
  }).catch(error => {
    publish({ ready: true, status: null, error: error.message }); throw error
  }).finally(() => { inflight = null })
  return inflight
}
export function useLicense() {
  const { ready, status, error } = useSyncExternalStore(subscribe, current, current)
  useEffect(() => {
    void refreshLicense().catch(() => {})
    const tick = () => { if (!document.hidden) void refreshLicense().catch(() => {}) }
    const timer = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [])
  const activate = useCallback(async license_token => {
    const result = await callBackend('activate_license', { license_token })
    publish({ ready: true, status: result, error: '' })
    return result
  }, [])
  const clear = useCallback(async () => {
    const result = await callBackend('clear_license')
    publish({ ready: true, status: result, error: '' })
  }, [])
  return { ready, status, error, refresh: refreshLicense, activate, clear, active: status?.status === 'ACTIVE' }
}

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { callBackend, isTauri } from '../services/tauriBridge.js'
let snapshot = { ready: false, status: null, error: '', recoveryCode: '' }
let pending
const listeners = new Set()
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener) }
const current = () => snapshot
function publish(patch) { snapshot = { ...snapshot, ...patch }; listeners.forEach(listener => listener()) }
export async function refreshSecurity() {
  if (pending) return pending
  pending = callBackend('get_security_status').then(status => { publish({ ready: true, status, error: '' }); return status })
    .catch(error => { publish({ ready: true, status: null, error: error.message }); throw error })
    .finally(() => { pending = null })
  return pending
}
export function useSecurity() {
  const { ready, status, error, recoveryCode } = useSyncExternalStore(subscribe, current, current)
  useEffect(() => {
    void refreshSecurity().catch(() => {})
    const visibility = () => {
      if (document.hidden) {
        void callBackend('lock_app').then(next => publish({ status: next, ready: true })).catch(() => publish({ status: null, ready: true }))
      } else void refreshSecurity().catch(() => {})
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('focus', visibility)
    return () => { document.removeEventListener('visibilitychange', visibility); window.removeEventListener('focus', visibility) }
  }, [])
  const setup = useCallback(async pin => {
    const result = await callBackend('setup_pin', { pin })
    publish({ status: result.status, recoveryCode: result.recovery_code, error: '', ready: true })
    return result
  }, [])
  const unlock = useCallback(async pin => {
    const next = await callBackend('unlock_pin', { pin }); publish({ status: next, error: '' }); return next
  }, [])
  const recover = useCallback(async (recovery_code, new_pin) => {
    const next = await callBackend('reset_pin', { recovery_code, new_pin }); publish({ status: next, error: '' }); return next
  }, [])
  const biometric = useCallback(async () => {
    if (!isTauri()) throw new Error('Biometrik hanya tersedia pada Android.')
    const next = await callBackend('unlock_biometric'); publish({ status: next, error: '' }); return next
  }, [])
  const lock = useCallback(async () => {
    const next = await callBackend('lock_app'); publish({ status: next, ready: true }); return next
  }, [])
  const acknowledgeRecovery = useCallback(() => publish({ recoveryCode: '' }), [])
  return { ready, status, error, recoveryCode, setup, unlock, recover, biometric, lock, refresh: refreshSecurity, acknowledgeRecovery }
}

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { callBackend, isTauri } from '../services/tauriBridge.js'
let snapshot = { ready: false, status: null, error: '', recoveryCode: '' }
let pending
let biometricInProgress = false
let biometricFocusGraceUntil = 0
const listeners = new Set()
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener) }
const current = () => snapshot
function publish(patch) { snapshot = { ...snapshot, ...patch }; listeners.forEach(listener => listener()) }
function syncReminderPrivacy(status) {
  const appLocked = !status || (status.configured && !status.unlocked)
  void import('../services/localNotifications.js')
    .then(({ syncLocalNotifications }) => syncLocalNotifications({ appLocked }))
    .catch(() => {})
}
export async function refreshSecurity() {
  if (pending) return pending
  pending = callBackend('get_security_status').then(status => {
    publish({ ready: true, status, error: '' })
    syncReminderPrivacy(status)
    return status
  }).catch(error => {
    publish({ ready: true, status: null, error: error.message })
    syncReminderPrivacy(null)
    throw error
  }).finally(() => { pending = null })
  return pending
}
export async function withAndroidPicker(action) {
  biometricInProgress = true
  try {
    await callBackend('set_external_picker_active', { enabled: true })
    try { return await action() }
    finally { await callBackend('set_external_picker_active', { enabled: false }) }
  } finally {
    biometricFocusGraceUntil = Date.now() + 1000
    biometricInProgress = false
  }
}
export async function setBiometricSetting(pin, enabled) {
  if (!isTauri()) throw new Error('Biometrik hanya tersedia pada Android.')
  biometricInProgress = true
  try {
    const next = await callBackend('set_biometric_enabled', { pin, enabled })
    publish({ status: next, error: '' })
    syncReminderPrivacy(next)
    return next
  } finally {
    biometricFocusGraceUntil = Date.now() + 1000
    biometricInProgress = false
  }
}
export function isSecurityBusy() {
  return biometricInProgress || Date.now() < biometricFocusGraceUntil
}

export function useSecurity() {
  const { ready, status, error, recoveryCode } = useSyncExternalStore(subscribe, current, current)
  useEffect(() => {
    void refreshSecurity().catch(() => {})
    const visibility = () => {
      if (biometricInProgress || Date.now() < biometricFocusGraceUntil) return
      if (document.hidden) {
        if (snapshot.status?.configured) syncReminderPrivacy({ configured: true, unlocked: false })
        void callBackend('lock_app').then(next => {
          publish({ status: next, ready: true })
          syncReminderPrivacy(next)
        }).catch(() => {
          publish({ status: null, ready: true })
          syncReminderPrivacy(null)
        })
      } else void refreshSecurity().catch(() => {})
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('focus', visibility)
    return () => { document.removeEventListener('visibilitychange', visibility); window.removeEventListener('focus', visibility) }
  }, [])
  const setup = useCallback(async pin => {
    const result = await callBackend('setup_pin', { pin })
    publish({ status: result.status, recoveryCode: result.recovery_code, error: '', ready: true })
    syncReminderPrivacy(result.status)
    return result
  }, [])
  const unlock = useCallback(async pin => {
    const next = await callBackend('unlock_pin', { pin })
    publish({ status: next, error: '' })
    syncReminderPrivacy(next)
    return next
  }, [])
  const recover = useCallback(async (recovery_code, new_pin) => {
    const result = await callBackend('reset_pin', { recovery_code, new_pin })
    publish({ status: result.status, recoveryCode: result.recovery_code, error: '', ready: true })
    syncReminderPrivacy(result.status)
    return result.status
  }, [])
  const biometric = useCallback(async () => {
    if (!isTauri()) throw new Error('Biometrik hanya tersedia pada Android.')
    biometricInProgress = true
    try {
      const next = await callBackend('unlock_biometric')
      // Resume/visibility events from Android's biometric Activity can race the command.
      // Fetch the backend's authoritative session state after authentication completes.
      publish({ status: next, error: '' })
      syncReminderPrivacy(next)
      return next
    } finally {
      biometricFocusGraceUntil = Date.now() + 1000
      biometricInProgress = false
    }
  }, [])
  const lock = useCallback(async () => {
    const next = await callBackend('lock_app')
    publish({ status: next, ready: true })
    syncReminderPrivacy(next)
    return next
  }, [])
  const acknowledgeRecovery = useCallback(() => publish({ recoveryCode: '' }), [])
  return { ready, status, error, recoveryCode, setup, unlock, recover, biometric, lock, refresh: refreshSecurity, acknowledgeRecovery }
}

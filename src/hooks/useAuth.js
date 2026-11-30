/** Shared UI identity store: Supabase-verified online session or explicit demo mode. */
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { authConfigured, authService, supabase } from '../services/authService.js'

const SESSION_KEY = 'accupro.session' // legacy demo key; never stores Supabase credentials.
const listeners = new Set()

function readDemo() {
  try {
    const data = JSON.parse(localStorage.getItem(SESSION_KEY))
    return data?.mode === 'demo' ? { name: data.name, method: 'demo', mode: 'demo' } : null
  } catch { return null }
}

let state = { user: authConfigured ? null : readDemo(), ready: !authConfigured }
let starting
function publish(user, ready = true) {
  state = { user, ready }
  for (const listener of listeners) listener()
}
function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) }
function getSnapshot() { return state }

export function initializeAuth() {
  if (!authConfigured || starting) return starting ?? Promise.resolve()
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') publish(null)
    // INITIAL_SESSION is cached/unverified; do not trust it as an authenticated user.
  })
  starting = authService.getVerifiedProfile()
    .then(profile => publish(profile))
    .catch(async error => {
      const networkFailure = typeof navigator !== 'undefined' && navigator.onLine === false || error?.status === 0 || /fetch|network|offline/i.test(error?.message ?? '')
      if (!networkFailure) { publish(null); return }
      try { publish(await authService.getOfflineProfile()) }
      catch { publish(null) }
    })
  return starting
}

export function useAuth() {
  const { user, ready } = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  useEffect(() => { void initializeAuth() }, [])

  const signIn = useCallback((profile = {}) => {
    if (authConfigured) throw new Error('Login demo tidak tersedia bila Supabase telah dikonfigurasi.')
    const next = { name: String(profile.name ?? 'Pengguna Demo').slice(0, 60), method: 'demo', mode: 'demo' }
    localStorage.setItem(SESSION_KEY, JSON.stringify(next))
    publish(next)
  }, [])

  const refresh = useCallback(async () => {
    if (!authConfigured) return state.user
    const profile = await authService.getVerifiedProfile()
    publish(profile)
    return profile
  }, [])

  const updateName = useCallback(async (name) => {
    if (authConfigured) {
      const profile = await authService.updateName(name)
      publish(profile)
    } else signIn({ name })
  }, [signIn])

  const signOut = useCallback(async () => {
    if (authConfigured) {
      try { await authService.signOut() } finally { publish(null) }
    } else {
      localStorage.removeItem(SESSION_KEY)
      publish(null)
    }
  }, [])

  return { user, ready, isAuthenticated: Boolean(user), signIn, signOut, refresh, updateName }
}

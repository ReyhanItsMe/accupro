/**
 * Mengelola state sesi user (online & offline fallback).
 *
 * STUB: sesi disimpan di localStorage agar alur login / ProtectedRoute bisa dites
 * di browser. Nanti diganti dengan authService (Supabase Auth + sesi di SQLite lokal
 * via tauriBridge) — cukup ubah isi signIn/signOut, kontrak hook tetap sama.
 *
 * Memakai useSyncExternalStore supaya SEMUA pemakai hook (ProtectedRoute, TopHeader,
 * LoginPage) membaca satu sumber state yang sama tanpa perlu Context.
 */
import { useCallback, useSyncExternalStore } from 'react'

const SESSION_KEY = 'accupro.session'
const listeners = new Set()

let currentUser = readSession()

function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot() {
  return currentUser
}

function writeSession(next) {
  currentUser = next
  if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next))
  else localStorage.removeItem(SESSION_KEY)
  listeners.forEach((listener) => listener())
}

export function useAuth() {
  const user = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  /** TODO: terima sesi dari authService (Supabase) dan simpan juga ke SQLite via tauriBridge. */
  const signIn = useCallback((profile = {}) => {
    writeSession({ ...profile, signedInAt: new Date().toISOString() })
  }, [])

  /** TODO: panggil authService.signOut() lalu hapus sesi lokal. */
  const signOut = useCallback(() => {
    writeSession(null)
  }, [])

  return { user, isAuthenticated: user !== null, signIn, signOut }
}

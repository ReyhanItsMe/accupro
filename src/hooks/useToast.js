/**
 * Toast global (satu sumber, tanpa Context): panggil showToast('pesan') dari mana saja,
 * lalu render <Toast /> sekali di AppShell. Memakai useSyncExternalStore.
 */
import { useSyncExternalStore } from 'react'

const DURATION_MS = 2200

let current = null
let timer
const listeners = new Set()

function emit() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot() {
  return current
}

/** Tampilkan toast; otomatis hilang setelah ±2 detik. */
export function showToast(message) {
  current = { id: Date.now(), message }
  emit()
  clearTimeout(timer)
  timer = setTimeout(() => {
    current = null
    emit()
  }, DURATION_MS)
}

/** @returns {{ id: number, message: string } | null} toast yang sedang tampil. */
export function useToast() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

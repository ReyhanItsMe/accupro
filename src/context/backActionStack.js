import { useEffect, useRef } from 'react'

const backActions = []

export function registerBackAction(action) {
  if (typeof action !== 'function') return () => {}
  const entry = { action }
  backActions.push(entry)
  return () => {
    const index = backActions.lastIndexOf(entry)
    if (index >= 0) backActions.splice(index, 1)
  }
}

/** Runs the most recently opened UI action first (dialog, drawer, tour, etc.). */
export function dispatchBackAction() {
  for (let index = backActions.length - 1; index >= 0; index -= 1) {
    if (backActions[index].action() !== false) return true
  }
  return false
}

export function useBackAction(action, enabled = true) {
  const actionRef = useRef(action)
  useEffect(() => { actionRef.current = action }, [action])
  useEffect(() => {
    if (!enabled) return undefined
    return registerBackAction(() => actionRef.current?.())
  }, [enabled])
}

import { useCallback, useEffect, useRef, useState } from 'react'
import ConfirmDialog from '../components/atoms/ConfirmDialog.jsx'

/** Resolve an app-branded confirmation instead of invoking the WebView's native confirm sheet. */
export default function useConfirmDialog() {
  const [request, setRequest] = useState(null)
  const resolveRef = useRef(null)

  const requestConfirmation = useCallback(options => {
    if (resolveRef.current) return Promise.resolve(false)
    return new Promise(resolve => {
      resolveRef.current = resolve
      setRequest({
        title: options.title,
        description: options.description,
        confirmLabel: options.confirmLabel ?? 'Ya, lanjutkan',
        danger: options.danger ?? false,
      })
    })
  }, [])

  const settle = useCallback(confirmed => {
    const resolve = resolveRef.current
    if (!resolve) return
    resolveRef.current = null
    setRequest(null)
    resolve(confirmed)
  }, [])

  useEffect(() => () => {
    const resolve = resolveRef.current
    resolveRef.current = null
    resolve?.(false)
  }, [])

  const confirmationDialog = request ? <ConfirmDialog
    title={request.title}
    description={request.description}
    confirmLabel={request.confirmLabel}
    danger={request.danger}
    onClose={() => settle(false)}
    onConfirm={() => settle(true)}
  /> : null

  return { requestConfirmation, confirmationDialog }
}

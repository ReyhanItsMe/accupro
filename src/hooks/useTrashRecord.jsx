import { useCallback, useEffect, useRef, useState } from 'react'
import ConfirmDialog from '../components/atoms/ConfirmDialog.jsx'
import { showToast } from './useToast.js'
import { callBackend } from '../services/tauriBridge.js'

/** Shared confirmation and refresh flow for soft-deleting accounting records. */
export function useTrashRecord(onTrashed) {
  const [target, setTarget] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const onTrashedRef = useRef(onTrashed)

  useEffect(() => { onTrashedRef.current = onTrashed }, [onTrashed])

  const requestTrash = useCallback((recordType, recordId, label, scope = '') => {
    setError('')
    setTarget({ recordType, recordId, label, scope })
  }, [])

  const cancelTrash = useCallback(() => {
    if (!busy) {
      setTarget(null)
      setError('')
    }
  }, [busy])

  const confirmTrash = useCallback(async () => {
    if (!target || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await callBackend('trash_record', {
        record_type: target.recordType,
        record_id: target.recordId,
      })
      setTarget(null)
      showToast(`“${result?.label || target.label}” dipindahkan ke Sampah.`)
      try { await onTrashedRef.current?.(result) } catch { /* The move is committed; a later refresh can retry. */ }
    } catch (trashError) {
      setError(trashError?.message || 'Catatan belum berhasil dipindahkan ke Sampah.')
    } finally {
      setBusy(false)
    }
  }, [busy, target])

  const dialog = target ? <ConfirmDialog
    title="Pindahkan ke Sampah?"
    description={`“${target.label}” akan disembunyikan dari daftar aktif dan laporan terkait. Jurnal/subbuku yang terhubung (jika ada) ditangani bersama agar pembukuan tetap konsisten. Pulihkan sebelum masa simpan berakhir; setelah itu catatan akan dihapus permanen.${target.scope ? ` ${target.scope}` : ''}`}
    confirmLabel="Pindahkan ke Sampah"
    danger
    busy={busy}
    onClose={cancelTrash}
    onConfirm={confirmTrash}
  >
    {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
  </ConfirmDialog> : null

  return { requestTrash, trashDialog: dialog }
}

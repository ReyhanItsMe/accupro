import Overlay from './Overlay.jsx'
import Button from './Button.jsx'

/** Konfirmasi kustom pengganti window.confirm; callback hanya dijalankan setelah konfirmasi. */
export default function ConfirmDialog({ title, description, confirmLabel = 'Ya, lanjutkan', danger = false, onConfirm, onClose, busy = false, children }) {
  return <Overlay title={title} onClose={onClose} footer={<div className="flex gap-2">
    <Button className="min-w-0 flex-1" variant="secondary" onClick={onClose} disabled={busy}>Batal</Button>
    <Button className="min-w-0 flex-1" variant={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={busy}>{busy ? 'Memproses…' : confirmLabel}</Button>
  </div>}>
    <p className="text-sm leading-relaxed text-slate-600">{description}</p>
    {children}
  </Overlay>
}

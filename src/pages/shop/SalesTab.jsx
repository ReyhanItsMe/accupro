import { useCallback, useEffect, useState } from 'react'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import useConfirmDialog from '../../hooks/useConfirmDialog.jsx'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import ShopReceipt from './ShopReceipt.jsx'
import ReturnPanel from './ReturnPanel.jsx'
import { formatTime, todayISO } from './shopUtils.js'

/** Riwayat transaksi. Pembatalan membuat jurnal pembalik dan mengembalikan stok; catatan lama tidak dihapus. */
export default function SalesTab({ refreshKey, onChanged }) {
  const [returningId, setReturningId] = useState('')
  const ready = isRealBackend()
  const { requestConfirmation, confirmationDialog } = useConfirmDialog()
  const [sales, setSales] = useState([])
  const [voidingId, setVoidingId] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    if (!ready) return
    try {
      setSales(await callBackend('get_shop_sales', { limit: 50 }))
    } catch (e) {
      setError(e.message)
    }
  }, [ready])

  useEffect(() => { void Promise.resolve().then(load) }, [load, refreshKey])

  async function voidSale(sale) {
    setError('')
    setMessage('')
    if (reason.trim().length < 3) return setError('Tulis alasan pembatalan minimal 3 karakter.')
    if (!await requestConfirmation({
      title: `Batalkan ${sale.number}?`,
      description: `Transaksi ${formatRupiah(sale.total)} akan dibatalkan. Stok dikembalikan dan jurnal pembalik dibuat. Data penjualan tetap tersimpan.`,
      confirmLabel: 'Ya, batalkan',
      danger: true,
    })) return
    setBusy(true)
    try {
      await callBackend('void_shop_sale', { sale_id: sale.id, reason: reason.trim(), transaction_date: todayISO() })
      setMessage(`${sale.number} dibatalkan.`)
      setVoidingId('')
      setReason('')
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (!ready) {
    return <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk melihat riwayat kasir, buka aplikasi AccuPro di Android.</p>
  }

  return <section aria-label="Riwayat transaksi" className="space-y-4">
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}
    {sales.length === 0 && <p className="rounded-xl bg-white p-4 text-sm text-slate-500 shadow-sm">Belum ada transaksi kasir.</p>}
    {sales.map(sale => <div key={sale.id} className="space-y-3">
      <div className="flex flex-col gap-2 rounded-xl bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-slate-800"><span className="font-mono">{sale.number}</span> · {formatRupiah(sale.total)}</p>
          <p className="text-xs text-slate-500">{formatTime(sale.created_at)} · {sale.lines.length} produk · {sale.status === 'VOID' ? 'dibatalkan' : 'selesai'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {sale.status === 'COMPLETED' && sale.lines.some(l => l.quantity > (l.returned_qty ?? 0)) && <Button type="button" size="sm" variant="secondary" aria-expanded={returningId === sale.id} onClick={() => setReturningId(returningId === sale.id ? '' : sale.id)}>{returningId === sale.id ? 'Tutup retur' : 'Retur'}</Button>}
          {sale.status === 'COMPLETED' && voidingId !== sale.id && <Button type="button" size="sm" variant="secondary" onClick={() => { setVoidingId(sale.id); setReason(''); setError('') }}>Batalkan transaksi</Button>}
        </div>
      </div>
      {voidingId === sale.id && <div className="space-y-3 rounded-xl border border-red-100 bg-red-50/40 p-3">
        <Input id={`void-reason-${sale.id}`} label="Alasan pembatalan" value={reason} onChange={e => setReason(e.target.value)} maxLength={300} />
        <div className="flex gap-2">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => setVoidingId('')}>Tidak jadi</Button>
          <Button type="button" variant="danger" disabled={busy} onClick={() => voidSale(sale)}>{busy ? 'Membatalkan...' : 'Batalkan transaksi'}</Button>
        </div>
      </div>}
      {returningId === sale.id && <ReturnPanel sale={sale} onDone={() => { void load(); onChanged?.() }} />}
      <ShopReceipt sale={sale} />
    </div>)}
    {confirmationDialog}
  </section>
}

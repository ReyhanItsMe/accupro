import { useEffect, useState } from 'react'
import { callBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import { METHOD_LABEL, formatTime, newKey, todayISO } from './shopUtils.js'

const REFUND_METHODS = ['CASH', 'TRANSFER', 'QRIS', 'DEBIT']

/** Retur sebagian untuk satu transaksi. Stok dikembalikan sekali per baris, FIFO dibalik sesuai lapisan awal. */
export default function ReturnPanel({ sale, onDone }) {
  const [quantities, setQuantities] = useState({})
  const [refundMethod, setRefundMethod] = useState('CASH')
  const [reason, setReason] = useState('')
  const [history, setHistory] = useState([])
  const [key, setKey] = useState(newKey)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const returnable = sale.lines.filter(l => l.quantity - (l.returned_qty ?? 0) > 0)

  useEffect(() => {
    let alive = true
    callBackend('get_shop_returns', { sale_id: sale.id })
      .then(list => { if (alive) setHistory(list) })
      .catch(e => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [sale.id, message])

  async function submit() {
    setError('')
    setMessage('')
    const lines = Object.entries(quantities)
      .map(([saleLineId, quantity]) => ({ sale_line_id: saleLineId, quantity: Number(quantity) || 0 }))
      .filter(l => l.quantity > 0)
    if (lines.length === 0) return setError('Pilih minimal satu barang dan jumlah yang diretur.')
    if (reason.trim().length < 3) return setError('Tulis alasan retur minimal 3 karakter.')
    setBusy(true)
    try {
      const result = await callBackend('create_shop_return', {
        idempotency_key: key,
        sale_id: sale.id,
        transaction_date: todayISO(),
        reason: reason.trim(),
        refund_method: refundMethod,
        lines,
      })
      setMessage(`Retur tersimpan. Dikembalikan ${formatRupiah(result.amount)}.`)
      setQuantities({})
      setReason('')
      setKey(newKey())
      onDone?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return <section aria-label={`Retur ${sale.number}`} className="space-y-3 rounded-xl border border-amber-100 bg-amber-50/40 p-3">
    <h3 className="text-sm font-bold text-slate-800">Retur barang</h3>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-700">{message}</p>}
    {returnable.length === 0 && <p className="text-sm text-slate-600">Semua barang sudah diretur.</p>}
    {returnable.map(line => {
      const max = line.quantity - (line.returned_qty ?? 0)
      return <div key={line.id} className="grid grid-cols-[minmax(0,1fr)_7rem] items-end gap-2">
        <div className="min-w-0 text-sm">
          <p className="truncate font-medium text-slate-800">{line.product_name}</p>
          <p className="text-xs text-slate-500">Bisa diretur {max} dari {line.quantity}</p>
        </div>
        <Input id={`ret-${line.id}`} label="Jumlah" inputMode="numeric" value={quantities[line.id] ?? ''}
          placeholder="0" onChange={e => {
            const v = e.target.value.replace(/\D/g, '')
            setQuantities({ ...quantities, [line.id]: v === '' ? '' : String(Math.min(Number(v), max)) })
          }} />
      </div>
    })}
    {returnable.length > 0 && <>
      <Select id={`ret-method-${sale.id}`} label="Dikembalikan lewat" value={refundMethod} onChange={e => setRefundMethod(e.target.value)}>
        {REFUND_METHODS.map(m => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
      </Select>
      <Input id={`ret-reason-${sale.id}`} label="Alasan retur" value={reason} onChange={e => setReason(e.target.value)} maxLength={300} />
      <p className="text-[11px] text-slate-500">Retur penjualan kredit belum didukung. Pilih metode bayar tunai, transfer, QRIS, atau debit.</p>
      <Button type="button" disabled={busy} onClick={submit}>{busy ? 'Menyimpan retur...' : 'Simpan retur'}</Button>
    </>}
    {history.length > 0 && <div className="space-y-1 border-t border-amber-100 pt-2">
      <p className="text-xs font-semibold text-slate-700">Riwayat retur</p>
      {history.map(r => <p key={r.id} className="text-xs text-slate-600">{formatTime(r.created_at)} · {formatRupiah(r.amount)} · {METHOD_LABEL[r.refund_method] ?? r.refund_method} · {r.reason}</p>)}
    </div>}
  </section>
}

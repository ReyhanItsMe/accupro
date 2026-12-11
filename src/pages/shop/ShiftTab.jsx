import { useCallback, useEffect, useState } from 'react'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import useConfirmDialog from '../../hooks/useConfirmDialog.jsx'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import { formatTime, toInt } from './shopUtils.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'

function Message({ error, message }) {
  return <>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}
  </>
}

/** Shift kasir: buka, catat kas masuk dan keluar, lalu tutup dengan hitungan kas. Kas tidak dijurnal di rilis ini. */
export default function ShiftTab() {
  const ready = isRealBackend()
  const { requestConfirmation, confirmationDialog } = useConfirmDialog()
  const [state, setState] = useState({ open: false, shift: null })
  const [history, setHistory] = useState([])
  const [label, setLabel] = useState('')
  const [floatText, setFloatText] = useState('')
  const [movement, setMovement] = useState({ kind: 'IN', amount: '', reason: '' })
  const [counted, setCounted] = useState('')
  const [closeNote, setCloseNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    if (!ready) return
    try {
      const [current, past] = await Promise.all([callBackend('get_shop_shift'), callBackend('get_shop_shift_history', { limit: 20 })])
      setState(current)
      setHistory(past)
    } catch (e) {
      setError(e.message)
    }
  }, [ready])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  async function run(action, success) {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      await action()
      setMessage(success)
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function addMovement(e) {
    e.preventDefault()
    const amount = toInt(movement.amount)
    if (amount <= 0) return setError('Jumlah kas harus lebih dari nol.')
    if (movement.reason.trim().length < 3) return setError('Tulis alasan kas minimal 3 karakter.')
    await run(async () => {
      await callBackend('add_shop_cash_movement', { kind: movement.kind, amount, reason: movement.reason.trim() })
      setMovement({ kind: movement.kind, amount: '', reason: '' })
    }, movement.kind === 'IN' ? 'Kas masuk dicatat.' : 'Kas keluar dicatat.')
  }

  async function closeShift(e) {
    e.preventDefault()
    if (counted === '') return setError('Isi jumlah kas yang dihitung.')
    if (!await requestConfirmation({
      title: 'Tutup shift?',
      description: 'Shift akan ditutup dan tidak bisa dibuka lagi. Selisih kas dicatat di riwayat shift.',
      confirmLabel: 'Tutup shift',
      danger: true,
    })) return
    await run(async () => {
      await callBackend('close_shop_shift', { counted_cash: toInt(counted), note: closeNote.trim() })
      setCounted('')
      setCloseNote('')
    }, 'Shift ditutup.')
  }

  if (!ready) {
    return <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk memakai shift, buka aplikasi AccuPro di Android.</p>
  }

  const shift = state.shift
  return <section aria-label="Shift kasir" className="space-y-4">
    <Message error={error} message={message} />
    {!state.open && <form onSubmit={e => { e.preventDefault(); void run(async () => { await callBackend('open_shop_shift', { cashier_label: label.trim(), opening_float: toInt(floatText), note: '' }); setLabel(''); setFloatText('') }, 'Shift dibuka.') }} noValidate className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-2">
      <h2 className="font-bold text-slate-900 sm:col-span-2">Buka shift</h2><FormHelp id="shop-shift-open" className="sm:col-span-2" />
      <Input id="shift-label" label="Nama kasir" value={label} onChange={e => setLabel(e.target.value)} maxLength={80} />
      <Input id="shift-float" label="Kas awal (Rp)" inputMode="numeric" value={floatText} onChange={e => setFloatText(e.target.value)} />
      <div className="sm:col-span-2"><Button type="submit" disabled={busy || label.trim().length < 1}>Buka shift</Button></div>
    </form>}

    {state.open && shift && <div className="space-y-4">
      <div className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold text-slate-900">Shift aktif: {shift.cashier_label || 'Tanpa nama'}</h2>
        <p className="text-xs text-slate-500">Dibuka {formatTime(shift.opened_at)}</p>
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div><dt className="text-slate-500">Kas awal</dt><dd className="font-semibold tabular-nums">{formatRupiah(shift.opening_float)}</dd></div>
          <div><dt className="text-slate-500">Penjualan tunai</dt><dd className="font-semibold tabular-nums">{formatRupiah(shift.cash_sales)}</dd></div>
          <div><dt className="text-slate-500">Kas masuk</dt><dd className="font-semibold tabular-nums">{formatRupiah(shift.cash_in)}</dd></div>
          <div><dt className="text-slate-500">Kas keluar</dt><dd className="font-semibold tabular-nums">{formatRupiah(shift.cash_out)}</dd></div>
        </dl>
      </div>

      <form onSubmit={addMovement} noValidate className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-2">
        <h2 className="font-bold text-slate-900 sm:col-span-2">Kas masuk / keluar</h2><FormHelp id="shop-cash" className="sm:col-span-2" />
        <Select id="cash-kind" label="Jenis" value={movement.kind} onChange={e => setMovement({ ...movement, kind: e.target.value })}>
          <option value="IN">Kas masuk</option>
          <option value="OUT">Kas keluar</option>
        </Select>
        <Input id="cash-amount" label="Jumlah (Rp)" inputMode="numeric" value={movement.amount} onChange={e => setMovement({ ...movement, amount: e.target.value })} />
        <div className="sm:col-span-2"><Input id="cash-reason" label="Alasan" value={movement.reason} onChange={e => setMovement({ ...movement, reason: e.target.value })} maxLength={300} /></div>
        <div className="sm:col-span-2"><Button type="submit" variant="secondary" disabled={busy}>Catat kas</Button></div>
      </form>

      <form onSubmit={closeShift} noValidate className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-2">
        <h2 className="font-bold text-slate-900 sm:col-span-2">Tutup shift</h2><FormHelp id="shop-shift-close" className="sm:col-span-2" />
        <Input id="shift-counted" label="Kas dihitung (Rp)" inputMode="numeric" value={counted} onChange={e => setCounted(e.target.value)} />
        <Input id="shift-close-note" label="Catatan (opsional)" value={closeNote} onChange={e => setCloseNote(e.target.value)} maxLength={300} />
        <div className="sm:col-span-2"><Button type="submit" variant="danger" disabled={busy}>Tutup shift</Button></div>
      </form>
    </div>}

    <section aria-label="Riwayat shift" className="space-y-2">
      <h2 className="font-bold text-slate-900">Riwayat shift</h2>
      {history.filter(s => s.closed_at).length === 0 && <p className="text-sm text-slate-500">Belum ada shift yang ditutup.</p>}
      {history.filter(s => s.closed_at).map(s => <div key={s.id} className="rounded-xl bg-white p-3 text-sm shadow-sm">
        <p className="font-semibold text-slate-800">{s.cashier_label || 'Tanpa nama'} · {formatTime(s.opened_at)} s.d. {formatTime(s.closed_at)}</p>
        <p className="text-xs text-slate-600">Diharapkan {formatRupiah(s.expected_cash)} · Dihitung {formatRupiah(s.counted_cash)} · Selisih {formatRupiah(s.difference)}</p>
      </div>)}
    </section>
    {confirmationDialog}
  </section>
}

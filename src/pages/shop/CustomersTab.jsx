import { useCallback, useEffect, useState } from 'react'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import useConfirmDialog from '../../hooks/useConfirmDialog.jsx'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import { METHOD_LABEL, todayISO, toInt, newKey } from './shopUtils.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'

const PAY_METHODS = ['CASH', 'TRANSFER', 'QRIS', 'DEBIT']

/** Pelanggan dan piutang. Nama pelanggan harus unik; piutang dibayar sebagian atau penuh lewat pembayaran terpisah. */
export default function CustomersTab() {
  const ready = isRealBackend()
  const { requestConfirmation, confirmationDialog } = useConfirmDialog()
  const [customers, setCustomers] = useState([])
  const [form, setForm] = useState({ id: '', name: '', phone: '', note: '' })
  const [openId, setOpenId] = useState('')
  const [receivables, setReceivables] = useState([])
  const [pay, setPay] = useState({ itemId: '', method: 'CASH', amount: '', key: newKey() })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    if (!ready) return
    try {
      setCustomers(await callBackend('get_shop_customers'))
    } catch (e) {
      setError(e.message)
    }
  }, [ready])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  async function loadReceivables(id) {
    try {
      setReceivables(await callBackend('get_shop_receivables', { customer_id: id }))
    } catch (e) {
      setError(e.message)
    }
  }

  async function toggleOpen(id) {
    setError('')
    setMessage('')
    if (openId === id) return setOpenId('')
    setOpenId(id)
    setPay({ itemId: '', method: 'CASH', amount: '', key: newKey() })
    await loadReceivables(id)
  }

  async function run(action, success) {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      await action()
      setMessage(success)
      await load()
      if (openId) await loadReceivables(openId)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  function save(e) {
    e.preventDefault()
    if (form.name.trim().length < 2) return setError('Nama pelanggan minimal 2 karakter.')
    return run(async () => {
      await callBackend('save_shop_customer', { id: form.id, name: form.name.trim(), phone: form.phone.trim(), note: form.note.trim() })
      setForm({ id: '', name: '', phone: '', note: '' })
    }, form.id ? 'Pelanggan diubah.' : 'Pelanggan ditambahkan.')
  }

  async function setActive(c) {
    if (c.is_active && !await requestConfirmation({
      title: `Nonaktifkan ${c.name}?`,
      description: 'Pelanggan nonaktif tidak bisa dipilih untuk transaksi baru. Piutang yang sudah ada tetap tercatat.',
      confirmLabel: 'Nonaktifkan',
      danger: true,
    })) return
    void run(() => callBackend('set_shop_customer_active', { id: c.id, is_active: !c.is_active }), c.is_active ? 'Pelanggan dinonaktifkan.' : 'Pelanggan diaktifkan.')
  }

  async function payReceivable(e) {
    e.preventDefault()
    const amount = toInt(pay.amount)
    if (!pay.itemId) return setError('Pilih piutang yang dibayar.')
    if (amount <= 0) return setError('Jumlah bayar harus lebih dari nol.')
    if (!await requestConfirmation({
      title: 'Catat pembayaran piutang?',
      description: `Pembayaran ${formatRupiah(amount)} lewat ${METHOD_LABEL[pay.method]} akan dicatat ke pembukuan.`,
      confirmLabel: 'Catat pembayaran',
    })) return
    await run(async () => {
      await callBackend('pay_shop_receivable', { item_id: pay.itemId, method: pay.method, transaction_date: todayISO(), idempotency_key: pay.key, amount })
      setPay({ itemId: '', method: 'CASH', amount: '', key: newKey() })
    }, 'Pembayaran piutang dicatat.')
  }

  if (!ready) {
    return <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk memakai pelanggan, buka aplikasi AccuPro di Android.</p>
  }

  return <section aria-label="Pelanggan dan piutang" className="space-y-4">
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}

    <form onSubmit={save} noValidate className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-2">
      <h2 className="font-bold text-slate-900 sm:col-span-2">{form.id ? 'Ubah pelanggan' : 'Pelanggan baru'}</h2><FormHelp id="shop-customer" className="sm:col-span-2" />
      <Input id="customer-name" label="Nama" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} maxLength={120} />
      <Input id="customer-phone" label="Telepon (opsional)" inputMode="tel" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} maxLength={30} />
      <div className="sm:col-span-2"><Input id="customer-note" label="Catatan (opsional)" value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} maxLength={300} /></div>
      <div className="flex gap-2 sm:col-span-2">
        {form.id && <Button type="button" variant="secondary" onClick={() => setForm({ id: '', name: '', phone: '', note: '' })}>Batal ubah</Button>}
        <Button type="submit" disabled={busy}>{form.id ? 'Simpan perubahan' : 'Tambah pelanggan'}</Button>
      </div>
    </form>

    {customers.length === 0 && <p className="rounded-xl bg-white p-4 text-sm text-slate-500 shadow-sm">Belum ada pelanggan.</p>}
    <ul className="space-y-2">
      {customers.map(c => <li key={c.id} className={`rounded-xl bg-white p-3 shadow-sm ${c.is_active ? '' : 'opacity-60'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-slate-800">{c.name}{!c.is_active && ' (nonaktif)'}</p>
            <p className="text-xs text-slate-500">{c.phone || 'Tanpa telepon'} · Piutang {formatRupiah(c.balance)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="secondary" aria-expanded={openId === c.id} onClick={() => toggleOpen(c.id)}>{openId === c.id ? 'Tutup' : 'Piutang'}</Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => setForm({ id: c.id, name: c.name, phone: c.phone, note: c.note })}>Ubah</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setActive(c)}>{c.is_active ? 'Nonaktifkan' : 'Aktifkan'}</Button>
          </div>
        </div>
        {openId === c.id && <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
          {receivables.length === 0 && <p className="text-sm text-slate-500">Tidak ada piutang terbuka.</p>}
          <ul className="space-y-1">
            {receivables.map(r => <li key={r.id}>
              <button type="button" onClick={() => setPay({ ...pay, itemId: r.id, amount: String(r.remaining) })}
                className={`flex w-full items-center justify-between gap-2 rounded-lg p-2 text-left text-sm ${pay.itemId === r.id ? 'bg-blue-50 text-blue-800' : 'hover:bg-slate-50'}`}>
                <span>{r.transaction_date} · total {formatRupiah(r.amount)}</span>
                <strong className="tabular-nums">sisa {formatRupiah(r.remaining)}</strong>
              </button>
            </li>)}
          </ul>
          {receivables.length > 0 && <form onSubmit={payReceivable} noValidate className="grid gap-2 sm:grid-cols-3">
            <Select id={`pay-recv-method-${c.id}`} label="Dibayar lewat" value={pay.method} onChange={e => setPay({ ...pay, method: e.target.value })}>
              {PAY_METHODS.map(m => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
            </Select>
            <Input id={`pay-recv-amount-${c.id}`} label="Jumlah (Rp)" inputMode="numeric" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} />
            <div className="flex items-end"><Button type="submit" disabled={busy || !pay.itemId}>Catat bayar</Button></div>
          </form>}
        </div>}
      </li>)}
    </ul>
    {confirmationDialog}
  </section>
}

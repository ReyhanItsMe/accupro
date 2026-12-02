import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Button from '../../components/atoms/Button.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'

const today = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const modes = {
  invoice: {
    title: 'Invoice & Piutang', eyebrow: 'Penjualan kredit', item: 'Invoice',
    subtitle: 'Invoice kredit, piutang, penerimaan kas/bank, dan laporan memakai jurnal SQLite yang sama.',
  },
  bill: {
    title: 'Tagihan & Utang', eyebrow: 'Pembelian kredit', item: 'Tagihan',
    subtitle: 'Tagihan pemasok, utang, pembayaran kas/bank, dan laporan memakai jurnal SQLite yang sama.',
  },
  receivable: {
    title: 'Piutang', eyebrow: 'Subledger terhubung', item: 'Piutang',
    subtitle: 'Saldo dan aging piutang bersumber dari item yang juga diposting ke jurnal SQLite.',
  },
  payable: {
    title: 'Utang', eyebrow: 'Subledger terhubung', item: 'Utang',
    subtitle: 'Saldo dan aging utang bersumber dari item yang juga diposting ke jurnal SQLite.',
  },
}

export default function OpenItemsPage({ kind, mode }) {
  const isReceivable = kind === 'AR'
  const page = modes[mode] ?? modes[isReceivable ? 'receivable' : 'payable']
  const controlCode = isReceivable ? '1201' : '2101'
  const [asOf, setAsOf] = useState(today)
  const [date, setDate] = useState(today)
  const [due, setDue] = useState(today)
  const [party, setParty] = useState('')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [account, setAccount] = useState('')
  const [cash, setCash] = useState('')
  const [payAmount, setPayAmount] = useState('')
  const [payDate, setPayDate] = useState(today)
  const [selected, setSelected] = useState('')
  const [accounts, setAccounts] = useState([])
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(() => isRealBackend())
  const [createKey, setCreateKey] = useState(() => crypto.randomUUID())
  const [payKey, setPayKey] = useState(() => crypto.randomUUID())
  const ready = isRealBackend()
  const title = isReceivable ? 'piutang' : 'utang'
  const partyLabel = isReceivable ? 'Pelanggan' : 'Pemasok'
  const recognizedLabel = isReceivable ? 'Akun pendapatan' : 'Akun beban'
  const postingDescription = isReceivable
    ? `Jurnal mendebit akun pengendali ${controlCode} dan mengkredit akun pendapatan.`
    : `Jurnal mendebit akun beban dan mengkredit akun pengendali ${controlCode}.`
  const legacyRoute = mode === 'invoice' ? '/tools/legacy/invoice' : mode === 'bill' ? '/tools/legacy/bills' : isReceivable ? '/tools/legacy/receivable' : '/tools/legacy/payable'

  const load = useCallback(async () => {
    if (!ready) return
    setLoading(true)
    setError('')
    try {
      setData(await callBackend('get_open_items', { kind, as_of: asOf }))
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }, [ready, kind, asOf])

  useEffect(() => {
    if (!ready) return undefined
    let active = true
    Promise.all([
      callBackend('get_accounts'),
      callBackend('get_open_items', { kind, as_of: asOf }),
    ]).then(([rows, result]) => {
      if (!active) return
      setAccounts(rows.filter(row => row.is_active))
      setData(result)
    }).catch(loadError => {
      if (active) setError(loadError.message)
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [ready, kind, asOf])

  async function create(event) {
    event.preventDefault()
    setError('')
    if (!party.trim() || !description.trim() || !Number.isSafeInteger(Number(amount)) || Number(amount) <= 0 || !account) {
      setError('Isi pelanggan/pemasok, keterangan, nominal positif, dan akun pengakuan.')
      return
    }
    setLoading(true)
    try {
      await callBackend('create_open_item', {
        kind,
        party: party.trim(),
        transaction_date: date,
        due_date: due,
        description: description.trim(),
        recognized_account_id: account,
        amount: Number(amount),
        idempotency_key: createKey,
      })
      setCreateKey(crypto.randomUUID())
      setParty('')
      setDescription('')
      setAmount('')
      await load()
    } catch (createError) {
      setError(createError.message)
    } finally {
      setLoading(false)
    }
  }

  async function pay(event) {
    event.preventDefault()
    setError('')
    if (!selected || !cash || !Number.isSafeInteger(Number(payAmount)) || Number(payAmount) <= 0) {
      setError('Pilih akun kas/bank dan nominal pembayaran positif.')
      return
    }
    setLoading(true)
    try {
      await callBackend('pay_open_item', {
        id: selected,
        transaction_date: payDate,
        cash_account_id: cash,
        amount: Number(payAmount),
        idempotency_key: payKey,
      })
      setPayKey(crypto.randomUUID())
      setSelected('')
      setPayAmount('')
      await load()
    } catch (paymentError) {
      setError(paymentError.message)
    } finally {
      setLoading(false)
    }
  }

  function startPayment(item) {
    setSelected(item.id)
    setPayAmount(String(item.outstanding))
    setError('')
  }

  const age = data?.aging
  const visibleItems = data?.items ?? []

  return <div className="space-y-5">
    <PageHeader art eyebrow={page.eyebrow} title={page.title} subtitle={page.subtitle} />
    <nav aria-label="Penjualan kredit dan pembelian kredit" className="grid grid-cols-2 gap-2">
      <Link to="/invoice" aria-current={mode === 'invoice' ? 'page' : undefined} className={`rounded-xl border px-3 py-2.5 text-center text-xs font-semibold transition-colors ${mode === 'invoice' ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-blue-50'}`}>Invoice / Piutang</Link>
      <Link to="/bills" aria-current={mode === 'bill' ? 'page' : undefined} className={`rounded-xl border px-3 py-2.5 text-center text-xs font-semibold transition-colors ${mode === 'bill' ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-blue-50'}`}>Tagihan / Utang</Link>
    </nav>

    {!ready ? <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Modul terhubung ini memerlukan backend Go aktif. Jalankan aplikasi Capacitor atau backend Go lokal.</p> : <>
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <Input id="aging-date" type="date" label="Aging per tanggal" value={asOf} onChange={event => { setAsOf(event.target.value); setLoading(true); setError('') }} />
          <Button type="button" onClick={load} disabled={loading}>Hitung ulang</Button>
        </div>
      </div>

      <form onSubmit={create} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="font-bold">{page.item} kredit baru</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input id="item-party" label={partyLabel} value={party} onChange={event => setParty(event.target.value)} maxLength={120} required />
          <Input id="item-desc" label="Keterangan" value={description} onChange={event => setDescription(event.target.value)} maxLength={400} required />
          <Input id="item-date" type="date" label="Tanggal transaksi" value={date} onChange={event => setDate(event.target.value)} />
          <Input id="item-due" type="date" label="Jatuh tempo" value={due} onChange={event => setDue(event.target.value)} />
          <Input id="item-amount" type="number" min="1" step="1" label="Nominal (Rp)" value={amount} onChange={event => setAmount(event.target.value)} required />
          <Select id="item-recognized" label={recognizedLabel} value={account} onChange={event => setAccount(event.target.value)}>
            <option value="">Pilih akun</option>
            {accounts.filter(row => row.category === (isReceivable ? 'REVENUE' : 'EXPENSE')).map(row => <option key={row.id} value={row.id}>{row.code} · {row.name}</option>)}
          </Select>
        </div>
        <Button type="submit" disabled={loading || !account}>Posting {page.item.toLowerCase()} ke jurnal</Button>
        <p className="text-xs text-slate-500">{postingDescription} Pembayaran berikutnya memakai akun kas/bank dan memperbarui saldo item yang sama.</p>
      </form>
    </>}

    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {loading && <Skeleton className="h-40 rounded-2xl" />}

    {age && <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {[
        ['Belum jatuh tempo', age.current], ['1–30 hari', age.days_1_30], ['31–60 hari', age.days_31_60],
        ['61–90 hari', age.days_61_90], ['>90 hari', age.over_90],
      ].map(([label, value]) => <div key={label} className="rounded-xl bg-blue-50 p-3"><span className="block text-xs text-blue-700">{label}</span><strong className="text-sm tabular-nums">{formatRupiah(value)}</strong></div>)}
    </div>}

    {data && <section className="space-y-2">
      <h2 className="font-bold">Daftar {title}</h2>
      {data.unlinked_difference !== 0 && <p role="status" className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">Selisih buku besar dan daftar terbuka: {formatRupiah(data.unlinked_difference)}. Jurnal manual/legacy ke akun pengendali atau beda waktu pencatatan tidak otomatis menjadi item aging.</p>}
      {visibleItems.length === 0 ? <p className="text-sm text-slate-500">Belum ada {title} yang diposting.</p> : visibleItems.map(item => <div key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex justify-between gap-3"><strong className="text-sm">{item.party}</strong><strong className="text-sm tabular-nums">{formatRupiah(item.outstanding)}</strong></div>
        <p className="text-xs text-slate-500">Jatuh tempo {item.due_date} · Total {formatRupiah(item.amount)} · Dibayar {formatRupiah(item.settled)} · {item.age_days > 0 ? `${item.age_days} hari lewat jatuh tempo` : 'Belum jatuh tempo'}</p>
        {item.outstanding > 0 && <button type="button" onClick={() => startPayment(item)} className="mt-2 rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">Catat pembayaran</button>}
      </div>)}
    </section>}

    {selected && <form onSubmit={pay} className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50 p-4">
      <h2 className="font-bold">Bayar {title}</h2>
      <Input id="pay-date" type="date" label="Tanggal bayar" value={payDate} onChange={event => setPayDate(event.target.value)} />
      <Input id="pay-amount" type="number" min="1" step="1" label="Nominal bayar (Rp)" value={payAmount} onChange={event => setPayAmount(event.target.value)} />
      <Select id="pay-cash" label="Kas / bank" value={cash} onChange={event => setCash(event.target.value)}>
        <option value="">Pilih akun</option>
        {accounts.filter(row => ['1101', '1102'].includes(row.code)).map(row => <option key={row.id} value={row.id}>{row.code} · {row.name}</option>)}
      </Select>
      <div className="flex gap-2">
        <Button type="submit" disabled={loading || !cash}>Posting pembayaran</Button>
        <Button type="button" variant="secondary" onClick={() => setSelected('')}>Batal</Button>
      </div>
    </form>}

    <p className="text-xs text-slate-500">Catatan browser pra-SQLite tidak diposting otomatis. <Link to={legacyRoute} className="font-semibold text-blue-700 underline">Lihat arsip lama</Link>; transaksi baru gunakan modul terhubung di atas.
    </p>
  </div>
}

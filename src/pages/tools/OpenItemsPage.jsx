import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FiTrash2 } from 'react-icons/fi'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { syncLocalNotifications } from '../../services/localNotifications.js'
import { useTrashRecord } from '../../hooks/useTrashRecord.jsx'
import { formatRupiah } from '../../utils/formatters.js'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Workspace from '../../components/layout/Workspace.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Button from '../../components/atoms/Button.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import FormHelp from '../../components/molecules/FormHelp.jsx'

const today = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const modes = {
  invoice: {
    title: 'Invoice & Piutang', eyebrow: 'Penjualan kredit', item: 'Invoice',
    subtitle: 'Invoice, piutang, penerimaan uang, dan laporan memakai catatan pembukuan yang sama.',
  },
  bill: {
    title: 'Tagihan & Utang', eyebrow: 'Pembelian kredit', item: 'Tagihan',
    subtitle: 'Tagihan pemasok, utang, pembayaran, dan laporan memakai catatan pembukuan yang sama.',
  },
  receivable: {
    title: 'Piutang', eyebrow: 'Tagihan pelanggan', item: 'Piutang',
    subtitle: 'Lihat sisa piutang dan berapa lama tagihan pelanggan terlambat dibayar.',
  },
  payable: {
    title: 'Utang', eyebrow: 'Tagihan pemasok', item: 'Utang',
    subtitle: 'Lihat sisa utang dan berapa lama tagihan pemasok belum dibayar.',
  },
}

export default function OpenItemsPage({ kind, mode }) {
  const isReceivable = kind === 'AR'
  const page = modes[mode] ?? modes[isReceivable ? 'receivable' : 'payable']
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
    ? 'Transaksi ini menambah piutang pelanggan dan pendapatan.'
    : 'Transaksi ini menambah utang pemasok dan beban.'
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
  const { requestTrash, trashDialog } = useTrashRecord(async () => {
    await load()
    void syncLocalNotifications({ appLocked: false }).catch(() => {})
  })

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
      void syncLocalNotifications({ appLocked: false }).catch(() => {})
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
      void syncLocalNotifications({ appLocked: false }).catch(() => {})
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
    <PageHeader dataTour={mode === 'invoice' ? 'invoice-page' : mode === 'bill' ? 'bills-page' : mode === 'receivable' ? 'receivable-aging-page' : 'payable-aging-page'} art eyebrow={page.eyebrow} title={page.title} subtitle={page.subtitle} />
    <nav aria-label="Penjualan kredit dan pembelian kredit" className="grid grid-cols-2 gap-2">
      <Link to="/invoice" aria-current={mode === 'invoice' ? 'page' : undefined} className={`rounded-xl border px-3 py-2.5 text-center text-xs font-semibold transition-colors ${mode === 'invoice' ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-blue-50'}`}>Invoice / Piutang</Link>
      <Link to="/bills" aria-current={mode === 'bill' ? 'page' : undefined} className={`rounded-xl border px-3 py-2.5 text-center text-xs font-semibold transition-colors ${mode === 'bill' ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-blue-50'}`}>Tagihan / Utang</Link>
    </nav>

    {!ready ? <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk mencatat transaksi baru, buka aplikasi AccuPro di Android.</p> : null}
    <Workspace sideFirst aside={ready ? <>
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <Input id="aging-date" type="date" label="Hitung keterlambatan hingga tanggal" value={asOf} onChange={event => { setAsOf(event.target.value); setLoading(true); setError('') }} />
          <Button type="button" onClick={load} disabled={loading}>Hitung ulang</Button>
        </div>
      </div>

      <form onSubmit={create} noValidate className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="font-bold">{page.item} kredit baru</h2><FormHelp id="open-items-new" />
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
        <Button type="submit" disabled={loading || !account}>Simpan {page.item.toLowerCase()}</Button>
        <p className="text-xs text-slate-500">{postingDescription} Pembayaran berikutnya memakai akun kas/bank dan memperbarui saldo item yang sama.</p>
      </form>
    </> : null}>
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
      {data.unlinked_difference !== 0 && <p role="status" className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">Ada selisih antara total piutang/utang di jurnal dan daftar tagihan sebesar {formatRupiah(data.unlinked_difference)}. Catatan lama atau jurnal yang dibuat manual mungkin belum masuk ke daftar ini.</p>}
      {visibleItems.length === 0 ? <p className="text-sm text-slate-500">Belum ada {title} yang tercatat.</p> : visibleItems.map(item => <div key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex justify-between gap-3"><strong className="text-sm">{item.party}</strong><strong className="text-sm tabular-nums">{formatRupiah(item.outstanding)}</strong></div>
        <p className="text-xs text-slate-500">Jatuh tempo {item.due_date} · Total {formatRupiah(item.amount)} · Dibayar {formatRupiah(item.settled)} · {item.age_days > 0 ? `${item.age_days} hari lewat jatuh tempo` : 'Belum jatuh tempo'}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {item.outstanding > 0 && <button type="button" onClick={() => startPayment(item)} className="rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">Catat pembayaran</button>}
          <button type="button" onClick={() => requestTrash('open_item', item.id, `${item.party} · ${page.item.toLowerCase()} ${formatRupiah(item.amount)}`, 'Invoice/tagihan ini dan semua pembayaran terkait dipindahkan bersama.')} className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:outline-none">
            <FiTrash2 aria-hidden /> Pindahkan ke Sampah
          </button>
        </div>
      </div>)}
    </section>}

    {selected && <form onSubmit={pay} className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50 p-4">
      <h2 className="font-bold">Bayar {title}</h2><FormHelp id="open-items-pay" />
      <Input id="pay-date" type="date" label="Tanggal bayar" value={payDate} onChange={event => setPayDate(event.target.value)} />
      <Input id="pay-amount" type="number" min="1" step="1" label="Nominal bayar (Rp)" value={payAmount} onChange={event => setPayAmount(event.target.value)} />
      <Select id="pay-cash" label="Kas / bank" value={cash} onChange={event => setCash(event.target.value)}>
        <option value="">Pilih akun</option>
        {accounts.filter(row => ['1101', '1102'].includes(row.code)).map(row => <option key={row.id} value={row.id}>{row.code} · {row.name}</option>)}
      </Select>
      <div className="flex gap-2">
        <Button type="submit" disabled={loading || !cash}>Simpan pembayaran</Button>
        <Button type="button" variant="secondary" onClick={() => setSelected('')}>Batal</Button>
      </div>
    </form>}

    {trashDialog}
    <p className="text-xs text-slate-500">Catatan dari versi lama tidak dimasukkan otomatis ke jurnal. <Link to={legacyRoute} className="font-semibold text-blue-700 underline">Lihat arsip lama</Link>; transaksi baru dicatat melalui formulir di atas.
    </p>
    </Workspace>
  </div>
}

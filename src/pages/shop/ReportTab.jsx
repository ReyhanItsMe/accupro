import { useEffect, useState } from 'react'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import { METHOD_LABEL, todayISO } from './shopUtils.js'

function Stat({ label, value, strong = false }) {
  return <div className="rounded-xl bg-white p-3 shadow-sm">
    <dt className="text-xs text-slate-500">{label}</dt>
    <dd className={`tabular-nums ${strong ? 'text-lg font-bold text-slate-900' : 'text-base font-semibold text-slate-800'}`}>{value}</dd>
  </div>
}

/** Laporan kasir per rentang tanggal. Laba kotor memakai HPP yang tersimpan saat transaksi, bukan tebakan ulang. */
export default function ReportTab() {
  const ready = isRealBackend()
  const [from, setFrom] = useState(() => todayISO().slice(0, 8) + '01')
  const [to, setTo] = useState(todayISO)
  const [report, setReport] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run() {
    setError('')
    if (!from || !to || from > to) return setError('Tanggal awal harus sebelum atau sama dengan tanggal akhir.')
    setBusy(true)
    try {
      setReport(await callBackend('get_shop_report', { from, to }))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => { if (ready) void Promise.resolve().then(run) }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) {
    return <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk melihat laporan, buka aplikasi AccuPro di Android.</p>
  }

  return <section aria-label="Laporan kasir" className="space-y-4">
    <form onSubmit={e => { e.preventDefault(); void run() }} noValidate className="grid items-end gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-[1fr_1fr_auto]">
      <Input id="report-from" type="date" label="Dari" value={from} onChange={e => setFrom(e.target.value)} />
      <Input id="report-to" type="date" label="Sampai" value={to} onChange={e => setTo(e.target.value)} />
      <Button type="submit" disabled={busy}>{busy ? 'Memuat...' : 'Tampilkan'}</Button>
    </form>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {report && <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Transaksi" value={report.sales_count} />
        <Stat label="Dibatalkan" value={report.void_count} />
        <Stat label="Retur" value={report.return_count} />
        <Stat label="Penjualan kotor" value={formatRupiah(report.gross_sales)} />
        <Stat label="Diskon" value={formatRupiah(report.discount)} />
        <Stat label="PPN keluaran" value={formatRupiah(report.tax)} />
        <Stat label="Pendapatan bersih" value={formatRupiah(report.revenue)} />
        <Stat label="HPP" value={formatRupiah(report.cogs)} />
        <Stat label="Laba kotor" value={formatRupiah(report.gross_profit)} strong />
        <Stat label="Penjualan kredit" value={formatRupiah(report.credit_sales)} />
      </dl>
      <div className="grid gap-4 md:grid-cols-2">
        <section aria-label="Pembayaran" className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-sm font-bold text-slate-900">Pembayaran masuk</h2>
          {report.payments.length === 0 && <p className="text-sm text-slate-500">Belum ada pembayaran.</p>}
          {report.payments.map(p => <p key={p.method} className="flex justify-between text-sm"><span>{METHOD_LABEL[p.method] ?? p.method}</span><span className="tabular-nums">{formatRupiah(p.amount)}</span></p>)}
        </section>
        <section aria-label="Pengembalian" className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-sm font-bold text-slate-900">Pengembalian dana</h2>
          {report.refunds.length === 0 && <p className="text-sm text-slate-500">Belum ada retur.</p>}
          {report.refunds.map(p => <p key={p.method} className="flex justify-between text-sm"><span>{METHOD_LABEL[p.method] ?? p.method}</span><span className="tabular-nums">{formatRupiah(p.amount)}</span></p>)}
        </section>
      </div>
      <p className="text-xs text-slate-500">Periode {report.from} s.d. {report.to}. Angka mengikuti jurnal penjualan dan retur yang sudah tersimpan.</p>
    </div>}
  </section>
}

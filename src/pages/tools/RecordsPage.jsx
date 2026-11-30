/** Catatan operasional lokal (Invoice, Tagihan, Piutang, Utang).
 * Ini bukan posting otomatis ke jurnal: hanya daftar administrasi browser.
 */
import { useState } from 'react'
import { Link } from 'react-router'
import { FiPlus, FiTrash2, FiCheckCircle, FiClock, FiPieChart } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import ConfirmDialog from '../../components/atoms/ConfirmDialog.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import { showToast } from '../../hooks/useToast.js'
import { formatRupiah } from '../../utils/formatters.js'

const configs = {
  invoice: { title: 'Invoice', party: 'Pelanggan', subtitle: 'Catat invoice dan status pembayarannya.' },
  bills: { title: 'Tagihan', party: 'Penagih', subtitle: 'Daftar tagihan masuk dan tanggal jatuh tempo.' },
  receivable: { title: 'Piutang', party: 'Debitur', subtitle: 'Pantau piutang yang belum diterima.' },
  payable: { title: 'Hutang', party: 'Kreditur', subtitle: 'Pantau kewajiban yang belum dibayar.' },
}
function localToday() { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0,10) }
function storageKey(kind) { return `accupro.records.${kind}` }
function load(kind) { try { const data = JSON.parse(localStorage.getItem(storageKey(kind)) || '[]'); return Array.isArray(data) ? data : [] } catch { return [] } }
function save(kind, data) { try { localStorage.setItem(storageKey(kind), JSON.stringify(data)); return true } catch { showToast('Penyimpanan browser tidak tersedia'); return false } }

export default function RecordsPage({ kind }) {
  const config = configs[kind]
  const [records, setRecords] = useState(() => load(kind))
  const [formOpen, setFormOpen] = useState(false)
  const [party, setParty] = useState('')
  const [note, setNote] = useState('')
  const [amount, setAmount] = useState('')
  const [due, setDue] = useState(localToday)
  const [error, setError] = useState('')
  const [pendingDelete, setPendingDelete] = useState(null)
  const outstanding = records.filter(r => !r.paid).reduce((sum,r) => sum + r.amount, 0)
  const total = records.reduce((sum,r) => sum + r.amount, 0)
  const paid = total - outstanding
  function update(next) { if (save(kind, next)) { setRecords(next); return true } return false }
  function submit(e) {
    e.preventDefault()
    const n = Number(amount)
    if (!party.trim() || !note.trim() || !due || !Number.isSafeInteger(n) || n <= 0) { setError('Isi semua kolom dan nominal lebih dari nol.'); return }
    if (!update([{ id: crypto.randomUUID(), party: party.trim(), note: note.trim(), amount: Math.round(n), due, paid: false }, ...records])) return
    setParty(''); setNote(''); setAmount(''); setError(''); setFormOpen(false); showToast(`${config.title} ditambahkan`)
  }
  return <div className="space-y-4">
    <PageHeader art eyebrow="Administrasi" title={config.title} subtitle={config.subtitle} action={<Button size="sm" onClick={() => setFormOpen(!formOpen)}><FiPlus aria-hidden /> Baru</Button>} />
    <div className="grid grid-cols-2 gap-3"><InsightCard icon={FiClock} label="Belum lunas" value={formatRupiah(outstanding)} detail={`${records.filter(r => !r.paid).length} catatan aktif`} tone="amber" /><InsightCard icon={FiCheckCircle} label="Sudah lunas" value={formatRupiah(paid)} detail={`${records.filter(r => r.paid).length} selesai`} tone="emerald" /></div>
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-2 flex justify-between text-xs"><span className="flex items-center gap-1.5 font-semibold"><FiPieChart className="text-blue-600" aria-hidden /> Status pembayaran</span><span className="tabular-nums text-slate-500">{total ? Math.round(paid / total * 100) : 0}% lunas</span></div><div className="h-2 overflow-hidden rounded-full bg-amber-100"><div className="h-full rounded-full bg-linear-to-r from-blue-500 to-emerald-400 transition-[width] duration-500" style={{ width: `${total ? Math.max(0, Math.min(100, paid / total * 100)) : 0}%` }} /></div></div>
    <p className="text-xs text-slate-500">Catatan administratif tersimpan di browser ini. Belum otomatis menjadi transaksi jurnal.</p>
    {formOpen && <form onSubmit={submit} noValidate className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="font-semibold">Tambah {config.title}</h2>
      <Input label={config.party} id={`${kind}-party`} value={party} onChange={e => setParty(e.target.value)} required />
      <Input label="Keterangan" id={`${kind}-note`} value={note} onChange={e => setNote(e.target.value)} required />
      <div className="grid gap-3 sm:grid-cols-2"><Input label="Nominal (Rp)" id={`${kind}-amount`} type="number" min="1" value={amount} onChange={e => setAmount(e.target.value)} required /><Input label="Jatuh tempo" id={`${kind}-due`} type="date" value={due} onChange={e => setDue(e.target.value)} required /></div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => {setFormOpen(false); setError('')}}>Batal</Button><Button type="submit">Simpan</Button></div>
    </form>}
    {records.length ? <ul className="space-y-2">{records.map(r => <li key={r.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex min-w-0 items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-semibold">{r.party}</p><p className="truncate text-sm text-slate-600">{r.note}</p><p className="text-xs text-slate-500">Jatuh tempo: {r.due}</p></div><strong className="shrink-0 text-sm tabular-nums">{formatRupiah(r.amount)}</strong></div>
      <div className="mt-2 flex items-center gap-2"><button type="button" onClick={() => update(records.map(x => x.id === r.id ? {...x,paid:!x.paid} : x))} className={`flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${r.paid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}><FiCheckCircle aria-hidden />{r.paid ? 'Lunas' : 'Belum lunas'}</button><button type="button" onClick={() => setPendingDelete(r)} aria-label={`Hapus ${r.party}`} className="ml-auto cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><FiTrash2 aria-hidden /></button></div>
    </li>)}</ul> : <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">Belum ada {config.title.toLowerCase()}. Gunakan tombol Baru untuk menambah.</div>}
    {pendingDelete && <ConfirmDialog title="Hapus catatan?" description={`${pendingDelete.party} akan dihapus dari perangkat ini. Tindakan ini tidak dapat dibatalkan.`} confirmLabel="Hapus" danger onClose={() => setPendingDelete(null)} onConfirm={() => { update(records.filter(x => x.id !== pendingDelete.id)); setPendingDelete(null) }} />}
    <Link to="/journal/new" className="inline-block text-sm font-medium text-blue-600 hover:underline">Catat pembayaran di Jurnal →</Link>
  </div>
}

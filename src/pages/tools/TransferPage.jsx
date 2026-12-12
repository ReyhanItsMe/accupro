/** Transfer Kas ↔ Bank: membuat jurnal seimbang, tersimpan di layanan jurnal. */
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { FiArrowRight, FiCreditCard, FiCheckCircle } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import { showToast } from '../../hooks/useToast.js'
import { journalService } from '../../services/journalService.js'
import { formatRupiah } from '../../utils/formatters.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'
import Workspace from '../../components/layout/Workspace.jsx'

export default function TransferPage() {
  const navigate = useNavigate()
  const [from, setFrom] = useState('1-1100')
  const [to, setTo] = useState('1-1000')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(() => { const d = new Date(); return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10) })
  const [note, setNote] = useState('Transfer antar akun')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    const value = Number(amount)
    if (from === to || !date || !note.trim() || !Number.isSafeInteger(value) || value <= 0) { setError('Pilih dua akun berbeda dan isi tanggal, keterangan, serta nominal bulat lebih dari nol.'); return }
    setBusy(true); setError('')
    const names = {'1-1000': 'Kas', '1-1100': 'Bank'}
    try {
      await journalService.createJournal({ date, description: note.trim(), lines: [
        { accountCode: to, accountName: names[to], debit: value, credit: 0 },
        { accountCode: from, accountName: names[from], debit: 0, credit: value },
      ] })
      showToast('Transfer dicatat sebagai jurnal'); navigate('/journal')
    } catch (err) { setError(err.message || 'Gagal menyimpan transfer') } finally { setBusy(false) }
  }
  return <div className="space-y-4"><PageHeader dataTour="transfer-page" art eyebrow="Kas & bank" title="Transfer" subtitle="Pindahkan saldo Kas ↔ Bank dengan jurnal seimbang." />
    <Workspace sideFirst aside={
      <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="grid min-w-0 flex-1 place-items-center rounded-xl bg-slate-50 p-3 text-center"><FiCreditCard className="mb-1 text-blue-600" aria-hidden /><span className="text-xs text-slate-500">Dari</span><strong className="text-sm">{from === '1-1000' ? 'Kas' : 'Bank'}</strong></div><FiArrowRight className="h-5 w-5 shrink-0 text-blue-600" aria-hidden /><div className="grid min-w-0 flex-1 place-items-center rounded-xl bg-blue-50 p-3 text-center"><FiCheckCircle className="mb-1 text-emerald-600" aria-hidden /><span className="text-xs text-slate-500">Ke</span><strong className="text-sm">{to === '1-1000' ? 'Kas' : 'Bank'}</strong></div></div>
    }>
    <form onSubmit={submit} noValidate className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><FormHelp id="transfer" />
      <div className="grid gap-3 sm:grid-cols-2"><Select label="Dari" id="transfer-from" value={from} onChange={e => {setFrom(e.target.value); if (to === e.target.value) setTo(e.target.value === '1-1000' ? '1-1100' : '1-1000')}}><option value="1-1000">Kas</option><option value="1-1100">Bank</option></Select><Select label="Ke" id="transfer-to" value={to} onChange={e => {setTo(e.target.value); if (from === e.target.value) setFrom(e.target.value === '1-1000' ? '1-1100' : '1-1000')}}><option value="1-1000">Kas</option><option value="1-1100">Bank</option></Select></div>
      <Input id="transfer-amount" label="Nominal (Rp)" type="number" min="1" step="1" value={amount} onChange={e => setAmount(e.target.value)} required />
      <Input id="transfer-date" label="Tanggal" type="date" value={date} onChange={e => setDate(e.target.value)} required />
      <Input id="transfer-note" label="Keterangan" value={note} onChange={e => setNote(e.target.value)} required />
      <div className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">Debit {to === '1-1000' ? 'Kas' : 'Bank'}, Kredit {from === '1-1000' ? 'Kas' : 'Bank'} · {formatRupiah(Number(amount) || 0)}</div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <Button type="submit" disabled={busy}>{busy ? 'Menyimpan…' : 'Catat Transfer'}</Button>
    </form>
    </Workspace>
  </div>
}

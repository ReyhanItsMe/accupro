/** Tahun buku & rancangan saldo awal per tahun. Rancangan belum diposting ke jurnal agar tak menggandakan saldo demo. */
import { useState } from 'react'
import { FiAlertCircle, FiCheckCircle } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import CurrencyInput from '../../components/atoms/CurrencyInput.jsx'
import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import { useSettings } from '../../hooks/useSettings.js'
import { updateSettings } from '../../services/settingsService.js'
import { mockAccounts } from '../../services/mockData.js'
import { formatRupiah } from '../../utils/formatters.js'
import { showToast } from '../../hooks/useToast.js'

const EMPTY = {}
export default function FiscalPage() {
  const settings = useSettings()
  const [startMonth, setStartMonth] = useState(settings.fiscal.startMonth)
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [draft, setDraft] = useState(() => settings.fiscal.openingDrafts[new Date().getFullYear()]?.balances ?? EMPTY)
  const [error, setError] = useState('')
  function selectYear(next) { setYear(next); setDraft(settings.fiscal.openingDrafts[next]?.balances ?? EMPTY); setError('') }
  function change(code, side, value) { setDraft(prev => ({ ...prev, [code]: { debit: side === 'debit' ? value : 0, credit: side === 'credit' ? value : 0 } })) }
  const totalDebit = Object.values(draft).reduce((sum, v) => sum + (v.debit || 0), 0)
  const totalCredit = Object.values(draft).reduce((sum, v) => sum + (v.credit || 0), 0)
  function saveStartMonth() {
    try {
      updateSettings({ fiscal: { ...settings.fiscal, startMonth } })
      setError(''); showToast('Awal tahun fiskal disimpan')
    } catch { setError('Gagal menyimpan awal tahun fiskal.') }
  }
  function save(event) {
    event.preventDefault()
    if (!/^(19|20|21)\d{2}$/.test(year)) { setError('Tahun harus antara 1900–2199.'); return }
    if (totalDebit <= 0 || totalDebit !== totalCredit) { setError('Saldo awal wajib terisi dan total debit harus sama dengan kredit.'); return }
    try {
      updateSettings({ fiscal: { startMonth, openingDrafts: { ...settings.fiscal.openingDrafts, [year]: { balances: draft, savedAt: new Date().toISOString() } } } })
      setError(''); showToast(`Rancangan saldo awal ${year} disimpan`)
    } catch { setError('Gagal menyimpan rancangan saldo awal.') }
  }
  return <div className="space-y-4">
    <SettingsHeader title="Tahun Buku" subtitle="Tetapkan periode fiskal dan rancangan saldo awal tiap tahun." />
    <div className="rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">Saldo awal ini <strong>rancangan lokal</strong>, belum diposting ke jurnal atau dihitung dalam Neraca. Posting & rollover tahun buku membutuhkan Rust/SQLite agar tidak menggandakan saldo.</div>
    <form onSubmit={save} noValidate className="space-y-4">
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold">Periode buku</h2>
        <Select label="Awal tahun fiskal" id="start-month" value={startMonth} onChange={e => setStartMonth(e.target.value)}>
          {Array.from({ length: 12 }, (_, i) => <option key={i} value={String(i + 1)}>{new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(new Date(2026, i, 1))}</option>)}
        </Select>
        <Button type="button" variant="secondary" size="sm" onClick={saveStartMonth}>Simpan awal tahun fiskal</Button>
        <Input id="opening-year" label="Tahun saldo awal" type="number" inputMode="numeric" step="1" min="1900" max="2199" value={year} onChange={e => selectYear(e.target.value)} />
        <p className="text-xs text-slate-500">Simpan satu rancangan untuk tiap tahun; mengganti tahun akan menampilkan rancangan yang sudah tersimpan.</p>
      </section>
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold">Saldo awal per akun · {year || '—'}</h2>
        {mockAccounts.map(account => <div key={account.code} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
          <p className="mb-2 truncate text-sm font-medium" aria-label={`${account.code} ${account.name}`}>{account.code} · {account.name}</p>
          <div className="grid grid-cols-2 gap-2"><label className="min-w-0 text-xs text-slate-500">Debit<CurrencyInput aria-label={`Debit ${account.name}`} value={draft[account.code]?.debit ?? 0} onChange={n => change(account.code, 'debit', n)} /></label><label className="min-w-0 text-xs text-slate-500">Kredit<CurrencyInput aria-label={`Kredit ${account.name}`} value={draft[account.code]?.credit ?? 0} onChange={n => change(account.code, 'credit', n)} /></label></div>
        </div>)}
      </section>
      <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 text-sm ${totalDebit > 0 && totalDebit === totalCredit ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
        <span>Debit {formatRupiah(totalDebit)} · Kredit {formatRupiah(totalCredit)}</span>
        <span className="flex items-center gap-1 font-semibold">{totalDebit > 0 && totalDebit === totalCredit ? <FiCheckCircle aria-hidden /> : <FiAlertCircle aria-hidden />}{totalDebit > 0 && totalDebit === totalCredit ? 'Seimbang' : 'Belum seimbang'}</span>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <Button type="submit">Simpan Rancangan</Button>
    </form>
  </div>
}

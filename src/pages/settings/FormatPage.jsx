/** Pilihan format tampilan IDR; mengubah tampilan angka, bukan nilai jurnal atau kurs. */
import { useState } from 'react'
import Button from '../../components/atoms/Button.jsx'
import Select from '../../components/atoms/Select.jsx'
import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import { useSettings } from '../../hooks/useSettings.js'
import { updateSettings } from '../../services/settingsService.js'
import { showToast } from '../../hooks/useToast.js'

function example({ symbol, decimals, separators }) {
  const digits = decimals === '2' ? 2 : 0
  const value = new Intl.NumberFormat(separators === 'en-US' ? 'en-US' : 'id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(1234567.89)
  return symbol === 'none' ? value : `${symbol} ${value}`
}
export default function FormatPage() {
  const { format } = useSettings()
  const [draft, setDraft] = useState(() => ({ ...format }))
  const [error, setError] = useState('')
  const set = (key, value) => setDraft(prev => ({ ...prev, [key]: value }))
  function save() {
    try { updateSettings({ format: draft }); setError(''); showToast('Format tampilan disimpan') }
    catch { setError('Gagal menyimpan preferensi format.') }
  }
  return <div className="space-y-4"><SettingsHeader dataTour="format-page" title="Format & Mata Uang" subtitle="Pilih cara menampilkan nominal dalam aplikasi." />
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <Select id="symbol" label="Simbol mata uang" value={draft.symbol} onChange={e => set('symbol', e.target.value)}><option value="Rp">Rp (Rupiah)</option><option value="IDR">IDR</option><option value="none">Tanpa simbol</option></Select>
      <Select id="decimals" label="Angka desimal" value={draft.decimals} onChange={e => set('decimals', e.target.value)}><option value="0">Tanpa desimal (1.234)</option><option value="2">Dua desimal (1.234,00)</option></Select>
      <Select id="separators" label="Pemisah angka" value={draft.separators} onChange={e => set('separators', e.target.value)}><option value="id-ID">Indonesia: 1.234,56</option><option value="en-US">Internasional: 1,234.56</option></Select>
    </section>
    <div className="rounded-2xl bg-blue-50 p-4"><p className="text-xs font-medium text-blue-700">Pratinjau</p><p className="mt-1 text-2xl font-bold tabular-nums text-blue-900">{example(draft)}</p></div>
    <p className="text-xs text-slate-500">Mata uang pembukuan tetap IDR. Ubah simbol atau desimal hanya memengaruhi tampilan; konversi USD ↔ IDR tersedia di Tools dan tidak mengubah jurnal.</p>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    <Button onClick={save}>Simpan Format</Button>
  </div>
}

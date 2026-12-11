import { useCallback, useEffect, useState } from 'react'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import { todayISO, toInt } from './shopUtils.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'

const parsePercent = (text) => Math.round(Number(String(text).replace(',', '.')) * 100)

/** Pengaturan kasir dan PPN. PPN nonaktif secara default; tarif dan mode disimpan sebagai data bertanggal dan bersumber. */
export default function SettingsTab() {
  const ready = isRealBackend()
  const [settings, setSettings] = useState(null)
  const [taxRules, setTaxRules] = useState([])
  const [tax, setTax] = useState({ enabled: 'NO', percent: '', mode: 'EXCLUSIVE', effective: todayISO(), source: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    if (!ready) return
    try {
      const [s, rules] = await Promise.all([callBackend('get_shop_settings'), callBackend('get_shop_tax_rules')])
      setSettings(s)
      setTaxRules(rules)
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

  function saveSettings(e) {
    e.preventDefault()
    if (!settings) return
    void run(() => callBackend('save_shop_settings', settings), 'Pengaturan kasir disimpan.')
  }

  function saveTax(e) {
    e.preventDefault()
    const rate = parsePercent(tax.percent)
    if (tax.enabled === 'YES' && tax.source.trim().length < 3) return setError('Isi sumber regulasi (misalnya nomor peraturan) sebelum PPN diaktifkan.')
    if (tax.enabled === 'YES' && (tax.percent === '' || rate <= 0)) return setError('Isi tarif PPN yang lebih dari nol.')
    void run(async () => {
      await callBackend('save_shop_tax_rule', {
        enabled: tax.enabled === 'YES',
        rate_bps: rate,
        mode: tax.mode,
        berlaku_mulai: tax.effective,
        sumber: tax.source.trim(),
      })
      setTax({ ...tax, percent: '', source: '' })
    }, 'Aturan PPN disimpan.')
  }

  if (!ready) {
    return <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Untuk mengatur kasir, buka aplikasi AccuPro di Android.</p>
  }

  const latest = taxRules[0]
  return <section aria-label="Pengaturan kasir" className="space-y-5">
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}

    {settings && <form onSubmit={saveSettings} noValidate className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-2">
      <h2 className="font-bold text-slate-900 sm:col-span-2">Kasir</h2><FormHelp id="shop-settings" className="sm:col-span-2" />
      <Select id="set-shift" label="Wajib buka shift" value={settings.require_shift ? 'YES' : 'NO'} onChange={e => setSettings({ ...settings, require_shift: e.target.value === 'YES' })}>
        <option value="NO">Tidak</option>
        <option value="YES">Ya</option>
      </Select>
      <Select id="set-width" label="Lebar struk" value={String(settings.receipt_width)} onChange={e => setSettings({ ...settings, receipt_width: Number(e.target.value) })}>
        <option value="32">58 mm (32 karakter)</option>
        <option value="48">80 mm (48 karakter)</option>
      </Select>
      <Input id="set-pin" label="Diskon di atas (Rp) butuh PIN, 0 = tidak" inputMode="numeric" value={String(settings.discount_pin_threshold)} onChange={e => setSettings({ ...settings, discount_pin_threshold: toInt(e.target.value) })} />
      <Select id="set-scan" label="Umpan balik saat scan" value={settings.scan_feedback ? 'YES' : 'NO'} onChange={e => setSettings({ ...settings, scan_feedback: e.target.value === 'YES' })}>
        <option value="YES">Tampilkan</option>
        <option value="NO">Sembunyikan</option>
      </Select>
      <div className="sm:col-span-2"><Button type="submit" disabled={busy}>Simpan pengaturan kasir</Button></div>
    </form>}

    <form onSubmit={saveTax} noValidate className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-2">
      <h2 className="font-bold text-slate-900 sm:col-span-2">PPN</h2>
      <p className="text-xs text-slate-600 sm:col-span-2">
        Status sekarang: {latest?.enabled ? `aktif ${(latest.rate_bps / 100)}% (${latest.mode === 'INCLUSIVE' ? 'termasuk harga' : 'ditambahkan ke harga'}), berlaku ${latest.berlaku_mulai}, sumber: ${latest.sumber}` : 'nonaktif (default). Penjualan tidak memakai PPN.'}
      </p>
      <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 sm:col-span-2">Pastikan tarif dan mode sudah sesuai peraturan terbaru sebelum mengaktifkan. Aplikasi tidak memeriksa peraturan dari internet.</p>
      <Select id="tax-enabled" label="Status PPN" value={tax.enabled} onChange={e => setTax({ ...tax, enabled: e.target.value })}>
        <option value="NO">Nonaktif</option>
        <option value="YES">Aktif</option>
      </Select>
      <Input id="tax-rate" label="Tarif (%)" inputMode="decimal" value={tax.percent} onChange={e => setTax({ ...tax, percent: e.target.value })} />
      <Select id="tax-mode" label="Mode" value={tax.mode} onChange={e => setTax({ ...tax, mode: e.target.value })}>
        <option value="EXCLUSIVE">Eksklusif (ditambahkan ke harga)</option>
        <option value="INCLUSIVE">Inklusif (sudah termasuk harga)</option>
      </Select>
      <Input id="tax-date" type="date" label="Berlaku mulai" value={tax.effective} onChange={e => setTax({ ...tax, effective: e.target.value })} />
      <div className="sm:col-span-2"><Input id="tax-source" label="Sumber regulasi" value={tax.source} onChange={e => setTax({ ...tax, source: e.target.value })} maxLength={300} /></div>
      <div className="sm:col-span-2"><Button type="submit" disabled={busy}>Simpan aturan PPN</Button></div>
    </form>

    {taxRules.length > 0 && <section aria-label="Riwayat aturan PPN" className="space-y-1">
      <h2 className="text-sm font-bold text-slate-900">Riwayat aturan PPN</h2>
      {taxRules.map(r => <p key={r.id} className="text-xs text-slate-600">{r.berlaku_mulai} · {r.enabled ? 'aktif' : 'nonaktif'} · {r.rate_bps / 100}% · {r.mode} · {r.sumber || 'tanpa sumber'}</p>)}
    </section>}
  </section>
}

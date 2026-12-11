/** Tahun fiskal dan saldo awal terhubung: rancangan SQLite, pratinjau, lalu satu jurnal per tahun. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { FiAlertCircle, FiCheckCircle, FiInfo, FiLock } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import useConfirmDialog from '../../hooks/useConfirmDialog.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import CurrencyInput from '../../components/atoms/CurrencyInput.jsx'
import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import { useSettings } from '../../hooks/useSettings.js'
import { updateSettings } from '../../services/settingsService.js'
import { mockAccounts } from '../../services/mockData.js'
import { callBackend, isRealBackend } from '../../services/tauriBridge.js'
import { formatRupiah } from '../../utils/formatters.js'
import { showToast } from '../../hooks/useToast.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'

const EMPTY = {}
const LEGACY_CODES = { '1-1000': '1101', '1-1100': '1102', '1-1200': '1201', '1-1300': '1301', '2-1000': '2101', '3-1000': '3101', '4-1000': '4101', '5-1000': '5101', '5-2000': '5103', '5-3000': '5104' }
const mockRows = mockAccounts.map(row => ({
  ...row,
  id: row.code,
  category: ({ Aset: 'ASSET', Kewajiban: 'LIABILITY', Ekuitas: 'EQUITY', Pendapatan: 'REVENUE', Beban: 'EXPENSE' })[row.type],
  is_active: true,
}))

export default function FiscalPage() {
  const settings = useSettings()
  const ready = isRealBackend()
  const { requestConfirmation, confirmationDialog } = useConfirmDialog()
  const [startMonth, setStartMonth] = useState(String(settings.fiscal.startMonth))
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [accounts, setAccounts] = useState(ready ? [] : mockRows)
  const [draft, setDraft] = useState(() => ready ? EMPTY : (settings.fiscal.openingDrafts[new Date().getFullYear()]?.balances ?? EMPTY))
  const [opening, setOpening] = useState(null)
  const [fiscalLocked, setFiscalLocked] = useState(false)
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(ready)

  const load = useCallback(async () => {
    if (!ready) return
    setLoading(true)
    setError('')
    try {
      const [rows, config, result] = await Promise.all([
        callBackend('get_accounts'),
        callBackend('get_fiscal_settings'),
        callBackend('get_opening_balance', { fiscal_year: Number(year) }),
      ])
      setAccounts(rows)
      setStartMonth(String(config.start_month))
      setFiscalLocked(Boolean(config.locked))
      setOpening(result)
      setDraft(Object.fromEntries((result.lines ?? []).map(line => [line.account_id, { debit: line.debit, credit: line.credit }])))
      setPreview(null)
    } catch (loadError) {
      setAccounts([])
      setOpening(null)
      setFiscalLocked(true)
      setDraft(EMPTY)
      setPreview(null)
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }, [ready, year])

  useEffect(() => {
    if (!ready) return undefined
    let active = true
    Promise.resolve().then(async () => {
      try {
        const [rows, config, result] = await Promise.all([
          callBackend('get_accounts'),
          callBackend('get_fiscal_settings'),
          callBackend('get_opening_balance', { fiscal_year: Number(year) }),
        ])
        if (!active) return
        setAccounts(rows)
        setStartMonth(String(config.start_month))
        setFiscalLocked(Boolean(config.locked))
        setOpening(result)
        setDraft(Object.fromEntries((result.lines ?? []).map(line => [line.account_id, { debit: line.debit, credit: line.credit }])))
        setPreview(null)
      } catch (loadError) {
        if (active) {
          setAccounts([])
          setOpening(null)
          setFiscalLocked(true)
          setDraft(EMPTY)
          setPreview(null)
          setError(loadError.message)
        }
      } finally {
        if (active) setLoading(false)
      }
    })
    return () => { active = false }
  }, [ready, year])

  const balanceAccounts = useMemo(() => accounts.filter(account => ['ASSET', 'LIABILITY', 'EQUITY'].includes(account.category)), [accounts])
  const totalDebit = Object.values(draft).reduce((sum, line) => sum + (Number(line.debit) || 0), 0)
  const totalCredit = Object.values(draft).reduce((sum, line) => sum + (Number(line.credit) || 0), 0)
  const balanced = totalDebit > 0 && totalDebit === totalCredit
  const legacyDraft = settings.fiscal.openingDrafts[year]?.balances ?? EMPTY
  const hasLegacyDraft = Object.values(legacyDraft).some(line => Number(line?.debit) > 0 || Number(line?.credit) > 0)
  const keyFor = account => ready ? account.id : account.code

  function change(account, side, value) {
    const key = keyFor(account)
    setDraft(previous => ({
      ...previous,
      [key]: { debit: side === 'debit' ? value : 0, credit: side === 'credit' ? value : 0 },
    }))
    setPreview(null)
    setError('')
  }

  async function saveStartMonth() {
    setBusy(true); setError(''); setMessage('')
    try {
      if (ready) {
        await callBackend('set_fiscal_start_month', { start_month: Number(startMonth) })
        updateSettings({ fiscal: { ...settings.fiscal, startMonth } })
      } else {
        updateSettings({ fiscal: { ...settings.fiscal, startMonth } })
      }
      await load()
      showToast('Awal tahun fiskal tersimpan')
    } catch (saveError) { setError(saveError.message || 'Gagal menyimpan awal tahun fiskal.') }
    finally { setBusy(false) }
  }

  function draftLines() {
    return balanceAccounts.map(account => ({
      account_id: keyFor(account),
      debit: Number(draft[keyFor(account)]?.debit ?? 0),
      credit: Number(draft[keyFor(account)]?.credit ?? 0),
    })).filter(line => line.debit > 0 || line.credit > 0)
  }

  async function saveDraft(event) {
    event.preventDefault(); setError(''); setMessage(''); setPreview(null)
    if (!/^(19|20|21)\d{2}$/.test(year)) { setError('Tahun harus antara 1900–2199.'); return }
    if (!Number.isSafeInteger(totalDebit) || !Number.isSafeInteger(totalCredit) || !balanced) {
      setError('Saldo awal wajib seimbang; total debit harus sama dengan kredit dan lebih dari nol.')
      return
    }
    setBusy(true)
    try {
      if (ready) {
        const result = await callBackend('save_opening_balance_draft', { fiscal_year: Number(year), lines: draftLines() })
        setOpening(result)
        setDraft(Object.fromEntries(result.lines.map(line => [line.account_id, { debit: line.debit, credit: line.credit }])))
      } else {
        updateSettings({ fiscal: { ...settings.fiscal, openingDrafts: { ...settings.fiscal.openingDrafts, [year]: { balances: draft, savedAt: new Date().toISOString() } } } })
      }
      setMessage(`Rancangan saldo awal ${year} berhasil disimpan${ready ? ' di perangkat' : ' di pratinjau'}.`)
      showToast(`Rancangan saldo awal ${year} disimpan`)
    } catch (saveError) { setError(saveError.message || 'Gagal menyimpan rancangan saldo awal.') }
    finally { setBusy(false) }
  }

  async function importLegacyDraft() {
    setError(''); setMessage(''); setBusy(true)
    try {
      const byCode = new Map(accounts.map(account => [account.code, account]))
      const imported = []
      for (const [oldCode, amounts] of Object.entries(legacyDraft)) {
        const code = LEGACY_CODES[oldCode] ?? oldCode
        const account = byCode.get(code)
        const debit = Number(amounts?.debit ?? 0)
        const credit = Number(amounts?.credit ?? 0)
        if (debit === 0 && credit === 0) continue
        if (!account) throw new Error(`Akun lama ${oldCode} tidak ditemukan di Bagan Akun. Rancangan tetap tersimpan; tambahkan akun yang sesuai lalu coba lagi.`)
        if (!account.is_active) throw new Error(`Akun ${oldCode} sudah tidak aktif. Aktifkan dulu atau hapus saldonya sebelum impor.`)
        if (!['ASSET', 'LIABILITY', 'EQUITY'].includes(account.category)) throw new Error(`Akun ${oldCode} adalah akun laba-rugi dan tidak dapat diimpor sebagai saldo awal Neraca.`)
        imported.push({ account_id: account.id, debit, credit })
      }
      const result = await callBackend('save_opening_balance_draft', { fiscal_year: Number(year), lines: imported })
      setOpening(result)
      setDraft(Object.fromEntries(result.lines.map(line => [line.account_id, { debit: line.debit, credit: line.credit }])))
      setPreview(null)
      setMessage('Rancangan saldo awal lama berhasil dipindahkan ke pembukuan. Salinan lama tetap ada di cadangan data tambahan.')
    } catch (importError) { setError(importError.message || 'Rancangan lokal tidak dapat diimpor.') }
    finally { setBusy(false) }
  }

  async function prepare() {
    setBusy(true); setError(''); setMessage('')
    try { setPreview(await callBackend('preview_opening_balance', { fiscal_year: Number(year) })) }
    catch (previewError) { setError(previewError.message || 'Gagal menyiapkan pratinjau saldo awal.') }
    finally { setBusy(false) }
  }

  async function post() {
    if (!preview || preview.fiscal_year !== Number(year)) return
    const confirmed = await requestConfirmation({ title: 'Catat saldo awal?', description: `Catat saldo awal tahun buku ${year} pada ${preview.posting_date}? Total debit dan kredit masing-masing ${formatRupiah(preview.total_debit)}. Pencatatan hanya dapat dilakukan satu kali.`, confirmLabel: 'Catat saldo awal' })
    if (!confirmed) return
    setBusy(true); setError(''); setMessage('')
    try {
      const result = await callBackend('post_opening_balance', { fiscal_year: Number(year), fingerprint: preview.fingerprint })
      setMessage(`Saldo awal berhasil dicatat sebagai jurnal ${result.reference_no} pada ${result.posting_date}.`)
      await load()
    } catch (postError) { setError(postError.message || 'Saldo awal belum berhasil dicatat. Lihat pratinjau terbaru lalu coba lagi.') }
    finally { setBusy(false) }
  }

  function selectYear(next) {
    setYear(next)
    setPreview(null)
    setMessage('')
    setError('')
    if (!ready) setDraft(settings.fiscal.openingDrafts[next]?.balances ?? EMPTY)
    else {
      setOpening(null)
      setDraft(EMPTY)
      setFiscalLocked(true)
      setLoading(true)
    }
  }

  return <div className="space-y-4">
    <SettingsHeader dataTour="fiscal-page" title="Tahun Buku" subtitle="Atur awal tahun pembukuan dan saldo yang dibawa dari tahun sebelumnya." />
    <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-relaxed text-blue-900" role="note">
      <FiInfo className="mt-0.5 shrink-0 text-blue-700" aria-hidden />
      <p>Saldo awal hanya untuk akun Neraca (aset, kewajiban, dan modal). Periksa pratinjau sebelum menyimpan; saldo awal akan menjadi satu jurnal pada hari pertama tahun buku dan hanya dapat dicatat sekali. Pendapatan dan beban dimulai dari nol.</p>
    </div>
    {ready && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-semibold">Periode buku</h2><FormHelp id="fiscal-period" />
      <Select label="Awal tahun buku" id="start-month" value={startMonth} disabled={loading || busy || fiscalLocked} onChange={event => setStartMonth(event.target.value)}>
        {Array.from({ length: 12 }, (_, index) => <option key={index} value={String(index + 1)}>{new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(new Date(2026, index, 1))}</option>)}
      </Select>
      <Button type="button" variant="secondary" size="sm" disabled={busy || loading || fiscalLocked} onClick={saveStartMonth}>Simpan awal tahun buku</Button>
      {opening && Number(startMonth) !== opening.start_month && <p className="text-xs text-slate-500">Simpan perubahan awal tahun buku sebelum melihat pratinjau saldo awal.</p>}
      {fiscalLocked && (opening?.posted ? <p className="flex items-center gap-1 text-xs text-slate-500"><FiLock aria-hidden />Awal tahun buku terkunci setelah saldo awal dicatat; jurnal {opening.journal_id?.slice(0, 8)}.</p> : <p className="flex items-center gap-1 text-xs text-slate-500"><FiLock aria-hidden />Awal tahun buku terkunci karena saldo awal tahun lain sudah dicatat.</p>)}
      <Input id="opening-year" label="Tahun mulai saldo awal" type="number" inputMode="numeric" step="1" min="1900" max="2199" value={year} disabled={loading || busy} onChange={event => selectYear(event.target.value)} />
      {loading && <p className="text-xs text-slate-500">Memuat saldo awal…</p>}
    </section>}
    {!ready && <p className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600" role="note">Di pratinjau, kamu hanya bisa menyimpan rancangan. Untuk melihat pratinjau dan mencatat saldo awal ke pembukuan, buka aplikasi AccuPro di Android.</p>}
    {ready && hasLegacyDraft && !opening?.lines?.length && !opening?.posted && <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-xs text-slate-600">Ada rancangan saldo awal versi lama di perangkat untuk {year}. Rancangan tetap ada di cadangan data tambahan; pindahkan ke pembukuan setelah akun yang dipakai sesuai.</p>
      <Button type="button" variant="secondary" size="sm" disabled={busy || loading} onClick={importLegacyDraft}>Pindahkan rancangan lama</Button>
    </section>}
    <form onSubmit={saveDraft} noValidate className="space-y-4">
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">Saldo awal per akun · {year || '-'}</h2><FormHelp id="fiscal-opening" />{opening?.posted && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Sudah dicatat</span>}</div>
        {balanceAccounts.map(account => {
          const key = keyFor(account)
          const current = draft[key] ?? { debit: 0, credit: 0 }
          return <div key={key} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
            <p className="mb-2 truncate text-sm font-medium" aria-label={`${account.code} ${account.name}`}>{account.code} · {account.name}</p>
            {!account.is_active && (Number(current.debit) > 0 || Number(current.credit) > 0) && <p className="mb-2 text-xs text-amber-700">Akun tidak aktif. Hapus saldo pada baris ini sebelum menyimpan.</p>}
            <div className="grid grid-cols-2 gap-2">
              <label className="min-w-0 text-xs text-slate-500">Debit<CurrencyInput aria-label={`Debit ${account.name}`} disabled={loading || busy || opening?.posted || (!account.is_active && !(Number(current.debit) > 0 || Number(current.credit) > 0))} value={current.debit ?? 0} onChange={value => change(account, 'debit', value)} /></label>
              <label className="min-w-0 text-xs text-slate-500">Kredit<CurrencyInput aria-label={`Kredit ${account.name}`} disabled={loading || busy || opening?.posted || (!account.is_active && !(Number(current.debit) > 0 || Number(current.credit) > 0))} value={current.credit ?? 0} onChange={value => change(account, 'credit', value)} /></label>
            </div>
          </div>
        })}
        {accounts.length > 0 && balanceAccounts.length === 0 && <p className="text-sm text-slate-500">Belum ada akun Neraca aktif. Tambahkan akun aset, kewajiban, atau ekuitas di Bagan Akun.</p>}
      </section>
      <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 text-sm ${balanced ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-50 text-slate-600'}`}>
        <span>Debit {formatRupiah(totalDebit)} · Kredit {formatRupiah(totalCredit)}</span>
        <span className="flex items-center gap-1 font-semibold">{balanced ? <FiCheckCircle aria-hidden /> : <FiAlertCircle aria-hidden />}{balanced ? 'Seimbang' : 'Belum seimbang'}</span>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || loading || opening?.posted || !balanced}>Simpan Rancangan</Button>
        {ready && <Button type="button" variant="secondary" disabled={busy || loading || !opening?.lines?.length || opening?.posted || Number(startMonth) !== opening?.start_month} onClick={prepare}>Lihat pratinjau</Button>}
      </div>
    </form>
    {preview && <section className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm">
      <h2 className="font-bold">Pratinjau saldo awal {year}</h2>
      <p>Tanggal jurnal: {preview.posting_date}. Debit {formatRupiah(preview.total_debit)} · Kredit {formatRupiah(preview.total_credit)}.</p>
      <ul className="space-y-1">{preview.lines.map(line => <li key={line.account_id} className="flex justify-between gap-2 border-t border-blue-100 pt-1"><span>{line.code} · {line.name}</span><span className="shrink-0 tabular-nums">{line.debit ? `D ${formatRupiah(line.debit)}` : `K ${formatRupiah(line.credit)}`}</span></li>)}</ul>
      <Button type="button" disabled={busy} onClick={post}>Catat saldo awal</Button>
    </section>}
    {confirmationDialog}
  </div>
}

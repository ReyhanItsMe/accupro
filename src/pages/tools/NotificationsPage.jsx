/** Pengingat jatuh tempo dari subledger SQLite serta pilihan pengingat lokal perangkat. */
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FiAlertCircle, FiBell, FiCalendar, FiCheckCircle, FiClock, FiShield } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import Checkbox from '../../components/atoms/Checkbox.jsx'
import Input from '../../components/atoms/Input.jsx'
import Select from '../../components/atoms/Select.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Workspace from '../../components/layout/Workspace.jsx'
import InsightCard from '../../components/molecules/InsightCard.jsx'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { callBackend, isRealBackend, isTauri } from '../../services/tauriBridge.js'
import {
  getLocalNotificationSettings,
  getReminderDiagnostics,
  requestExactAlarmPermission,
  requestReminderPermissions,
  syncLocalNotifications,
  updateLocalNotificationSettings,
} from '../../services/localNotifications.js'
import {
  DUE_REMINDER_OFFSETS,
  normalizeReminderSettings,
} from '../../services/notificationSchedule.js'
import { formatRupiah } from '../../utils/formatters.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'

const legacyKinds = {
  invoice: { label: 'Invoice lama', to: '/tools/legacy/invoice' },
  bills: { label: 'Tagihan lama', to: '/tools/legacy/bills' },
  receivable: { label: 'Piutang lama', to: '/tools/legacy/receivable' },
  payable: { label: 'Utang lama', to: '/tools/legacy/payable' },
}

const dueOffsetLabels = { 7: 'H-7', 3: 'H-3', 1: 'H-1', 0: 'Hari jatuh tempo' }
const permissionLabels = {
  granted: 'Diizinkan',
  denied: 'Diblokir',
  prompt: 'Belum diminta',
  'prompt-with-rationale': 'Belum diminta',
  unavailable: 'Tidak tersedia',
  web: 'Hanya tersedia di Android',
}

function localISO(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function windowDates() {
  const today = new Date()
  const cutoff = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7)
  return { today: localISO(today), cutoff: localISO(cutoff) }
}

function readLegacyReminders(cutoff) {
  const reminders = []
  for (const [kind, meta] of Object.entries(legacyKinds)) {
    try {
      const records = JSON.parse(localStorage.getItem(`accupro.records.${kind}`) || '[]')
      if (!Array.isArray(records)) continue
      for (const record of records) {
        if (record && !record.paid && record.due && record.due <= cutoff) {
          reminders.push({ ...record, kind, label: meta.label, to: meta.to, outstanding: record.amount })
        }
      }
    } catch { /* Arsip browser yang rusak tidak menghalangi pengingat SQLite. */ }
  }
  return reminders.sort((a, b) => a.due.localeCompare(b.due) || String(a.id).localeCompare(String(b.id)))
}

async function loadReminders() {
  const { today, cutoff } = windowDates()
  if (!isRealBackend()) return { source: 'browser', items: readLegacyReminders(cutoff) }

  const [receivables, payables] = await Promise.all([
    callBackend('get_open_items', { kind: 'AR', as_of: today }),
    callBackend('get_open_items', { kind: 'AP', as_of: today }),
  ])
  const items = [
    ...(receivables.items ?? []).map(item => ({ ...item, kind: 'AR', label: 'Invoice / Piutang', to: '/invoice' })),
    ...(payables.items ?? []).map(item => ({ ...item, kind: 'AP', label: 'Tagihan / Utang', to: '/bills' })),
  ].filter(item => item.outstanding > 0 && item.due_date <= cutoff)
    .map(item => ({ ...item, due: item.due_date, note: `Sisa ${formatRupiah(item.outstanding)} dari ${formatRupiah(item.amount)}` }))
    .sort((a, b) => a.due.localeCompare(b.due) || a.party.localeCompare(b.party))
  return { source: 'sqlite', items }
}

function SettingsToggle({ checked, disabled, label, detail, onChange }) {
  return <label className={`flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 ${disabled ? 'opacity-60' : ''}`}>
    <Checkbox checked={checked} disabled={disabled} onChange={onChange} />
    <span className="min-w-0"><span className="block text-sm font-semibold text-slate-800">{label}</span>{detail && <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{detail}</span>}</span>
  </label>
}

function OffsetChoices({ choices, selected, disabled, onToggle, ariaLabel }) {
  return <fieldset disabled={disabled} className="flex flex-wrap gap-2 disabled:opacity-60" aria-label={ariaLabel}>
    {choices.map(offset => <label key={offset} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
      <Checkbox checked={selected.includes(offset)} onChange={() => onToggle(offset)} />
      {dueOffsetLabels[offset]}
    </label>)}
  </fieldset>
}

export default function NotificationsPage() {
  const { data, isLoading, error, refresh } = useAsyncData(loadReminders)
  const items = data?.items ?? []
  const connected = data?.source === 'sqlite'
  const totalOutstanding = items.reduce((sum, item) => sum + (item.outstanding ?? item.amount ?? 0), 0)
  const native = isTauri()
  const [settings, setSettings] = useState(() => normalizeReminderSettings())
  const [diagnostics, setDiagnostics] = useState(null)
  const [settingsLoading, setSettingsLoading] = useState(true)
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsError, setSettingsError] = useState('')
  const [settingsNotice, setSettingsNotice] = useState('')

  async function refreshNotificationStatus() {
    const next = await getReminderDiagnostics()
    setDiagnostics(next)
    return next
  }

  useEffect(() => {
    let active = true
    Promise.all([getLocalNotificationSettings(), getReminderDiagnostics()])
      .then(([preferences, status]) => {
        if (!active) return
        setSettings(preferences)
        setDiagnostics(status)
      })
      .catch(() => {
        if (active) setSettingsError('Setelan pengingat belum bisa dibaca.')
      })
      .finally(() => { if (active) setSettingsLoading(false) })
    return () => { active = false }
  }, [])

  async function saveSettings(patch) {
    setSavingSettings(true)
    setSettingsError('')
    setSettingsNotice('')
    try {
      const updated = await updateLocalNotificationSettings(patch)
      setSettings(updated)
      const result = await syncLocalNotifications({ appLocked: false })
      const status = await refreshNotificationStatus()
      if (result.status === 'granted') setSettingsNotice(`${result.scheduled} pengingat terjadwal di perangkat.`)
      else if (updated.enabled) setSettingsNotice('Setelan tersimpan. Izinkan notifikasi perangkat agar pengingat dapat dijadwalkan.')
      else setSettingsNotice('Semua pengingat lokal telah dimatikan.')
      return status
    } catch (saveError) {
      setSettingsError(saveError.message || 'Setelan pengingat belum bisa disimpan.')
      throw saveError
    } finally {
      setSavingSettings(false)
    }
  }

  async function requestPermission() {
    setSavingSettings(true)
    setSettingsError('')
    setSettingsNotice('')
    try {
      const permission = await requestReminderPermissions()
      if (permission === 'granted') {
        await updateLocalNotificationSettings({ enabled: true })
        const result = await syncLocalNotifications({ appLocked: false })
        setSettingsNotice(`${result.scheduled} pengingat terjadwal di perangkat.`)
      } else if (permission === 'denied') {
        setSettingsNotice('Izin diblokir. Buka Setelan HP → Aplikasi → AccuPro → Notifikasi untuk mengizinkannya.')
      } else {
        setSettingsNotice('Izin notifikasi belum diberikan.')
      }
      await refreshNotificationStatus()
      setSettings(prev => ({ ...prev, enabled: permission === 'granted' ? true : prev.enabled }))
    } catch (permissionError) {
      setSettingsError(permissionError.message || 'Izin notifikasi belum bisa diminta.')
    } finally {
      setSavingSettings(false)
    }
  }

  async function requestExactAlarm() {
    setSavingSettings(true)
    setSettingsError('')
    setSettingsNotice('')
    try {
      const exactAlarm = await requestExactAlarmPermission()
      await refreshNotificationStatus()
      const result = await syncLocalNotifications({ appLocked: false })
      setSettingsNotice(exactAlarm === 'granted'
        ? `${result.scheduled} pengingat dijadwalkan; alarm tepat diizinkan.`
        : 'Akses alarm tepat belum aktif. Android masih dapat menunda waktu pengingat.')
    } catch (alarmError) {
      setSettingsError(alarmError.message || 'Setelan alarm tepat belum bisa dibuka.')
    } finally {
      setSavingSettings(false)
    }
  }

  function toggleOffset(key, offset) {
    const selected = new Set(settings[key])
    if (selected.has(offset)) selected.delete(offset)
    else selected.add(offset)
    void saveSettings({ [key]: [...selected] }).catch(() => {})
  }

  return <div className="space-y-4">
    <PageHeader dataTour="notifications-page" art eyebrow="Pengingat pembayaran" title="Jatuh tempo" subtitle="Lihat tagihan yang akan jatuh tempo atau sudah lewat, lalu atur pengingat lokal di HP." />

    <Workspace aside={
      <section aria-labelledby="local-reminders-title" className="space-y-4 rounded-2xl border border-blue-100 bg-blue-50/60 p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-blue-700"><FiBell aria-hidden /></span>
          <div className="min-w-0 flex-1"><h2 id="local-reminders-title" className="font-bold text-slate-900">Pengingat lokal perangkat</h2><FormHelp id="notifications" /><p className="mt-1 text-xs leading-relaxed text-slate-600">Jadwal disimpan di HP dan dapat berbunyi tanpa internet. H-1 dan hari jatuh tempo pukul 09.00 aktif sebagai pilihan awal; kamu dapat mengubah hari serta jamnya.</p></div>
        </div>
        {!native && <p className="rounded-xl bg-white p-3 text-xs leading-relaxed text-slate-600">Pengingat otomatis hanya tersedia saat AccuPro dijalankan sebagai aplikasi Android. Setelan ini dapat dilihat di pratinjau, tetapi notifikasi tidak dijadwalkan dari browser.</p>}
        {native && <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3">
            <div><p className="text-xs font-semibold text-slate-600">Izin notifikasi</p><p className="mt-0.5 text-sm font-bold text-slate-900">{permissionLabels[diagnostics?.permission] ?? (settingsLoading ? 'Memeriksa…' : 'Belum diperiksa')}</p></div>
            {diagnostics?.permission !== 'granted' && <Button size="sm" disabled={savingSettings || settingsLoading} onClick={requestPermission}>Izinkan notifikasi</Button>}
            {diagnostics?.permission === 'granted' && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"><FiCheckCircle className="mr-1 inline" aria-hidden />Aktif</span>}
          </div>
          {diagnostics?.permission === 'denied' && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">Izin pernah ditolak. Aktifkan secara manual di Setelan HP → Aplikasi → AccuPro → Notifikasi.</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3">
            <div className="flex min-w-0 items-start gap-2"><FiClock className="mt-0.5 shrink-0 text-blue-700" aria-hidden /><div><p className="text-xs font-semibold text-slate-600">Alarm tepat Android</p><p className="mt-0.5 text-xs leading-relaxed text-slate-500">{diagnostics?.exactAlarm === 'granted' ? 'Diizinkan; jadwal lebih dekat ke jam pilihan.' : 'Jika tidak diizinkan, Android dapat menunda pengingat.'}</p></div></div>
            {diagnostics?.exactAlarm !== 'granted' && <Button variant="secondary" size="sm" disabled={savingSettings || settingsLoading} onClick={requestExactAlarm}>Atur alarm tepat</Button>}
          </div>
          <SettingsToggle checked={settings.enabled} disabled={settingsLoading || savingSettings} label="Aktifkan pengingat lokal" detail="Matikan untuk membatalkan seluruh pengingat AccuPro yang belum tampil." onChange={event => { void saveSettings({ enabled: event.target.checked }).catch(() => {}) }} />
          <div className="grid gap-3 sm:grid-cols-2">
            <SettingsToggle checked={settings.dueReminders} disabled={settingsLoading || savingSettings || !settings.enabled} label="Jatuh tempo invoice & tagihan" detail="Mengikuti sisa piutang pelanggan dan utang pemasok yang belum lunas." onChange={event => { void saveSettings({ dueReminders: event.target.checked }).catch(() => {}) }} />
          </div>
          {settings.dueReminders && <div className="space-y-3 rounded-xl bg-white p-3">
            <h3 className="text-sm font-semibold text-slate-800">Jadwal jatuh tempo</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <SettingsToggle checked={settings.receivableReminders} disabled={settingsLoading || savingSettings || !settings.enabled} label="Invoice / piutang" onChange={event => { void saveSettings({ receivableReminders: event.target.checked }).catch(() => {}) }} />
              <SettingsToggle checked={settings.payableReminders} disabled={settingsLoading || savingSettings || !settings.enabled} label="Tagihan / utang" onChange={event => { void saveSettings({ payableReminders: event.target.checked }).catch(() => {}) }} />
            </div>
            <OffsetChoices choices={DUE_REMINDER_OFFSETS} selected={settings.dueOffsets} disabled={settingsLoading || savingSettings || !settings.enabled} ariaLabel="Jadwal jatuh tempo" onToggle={offset => toggleOffset('dueOffsets', offset)} />
          </div>}
          <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
            <Input id="local-reminder-time" type="time" label="Jam pengingat (waktu HP)" value={settings.reminderTime} disabled={settingsLoading || savingSettings || !settings.enabled} onChange={event => { void saveSettings({ reminderTime: event.target.value }).catch(() => {}) }} />
            <SettingsToggle checked={settings.backupReminders} disabled={settingsLoading || savingSettings || !settings.enabled} label="Pengingat cadangan pembukuan" detail="Cadangan tetap dibuat manual dari menu Penyimpanan." onChange={event => { void saveSettings({ backupReminders: event.target.checked }).catch(() => {}) }} />
          </div>
          {settings.backupReminders && <Select id="backup-reminder-interval" label="Ingatkan membuat cadangan setiap" value={String(settings.backupIntervalDays)} disabled={settingsLoading || savingSettings || !settings.enabled} onChange={event => { void saveSettings({ backupIntervalDays: Number(event.target.value) }).catch(() => {}) }}><option value="7">7 hari</option><option value="14">14 hari</option><option value="30">30 hari</option><option value="60">60 hari</option><option value="90">90 hari</option><option value="180">180 hari</option><option value="365">1 tahun</option></Select>}
          <SettingsToggle checked={settings.stockReminders} disabled={settingsLoading || savingSettings || !settings.enabled} label="Pengingat stok menipis" detail="Hanya aktif saat toko (mode kasir) dipakai." onChange={event => { void saveSettings({ stockReminders: event.target.checked }).catch(() => {}) }} />
          {settings.stockReminders && <Select id="stock-alert-threshold" label="Ingatkan jika stok tinggal" value={String(settings.stockAlertThreshold)} disabled={settingsLoading || savingSettings || !settings.enabled} onChange={event => { void saveSettings({ stockAlertThreshold: Number(event.target.value) }).catch(() => {}) }}><option value="3">3 atau kurang</option><option value="5">5 atau kurang</option><option value="10">10 atau kurang</option><option value="20">20 atau kurang</option></Select>}
          {settings.stockReminders && <FormHelp id="stock-alert" />}
          <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-white p-3 text-xs leading-relaxed text-slate-600"><FiShield className="mt-0.5 shrink-0 text-blue-700" aria-hidden /><p>Saat AccuPro terkunci, isi notifikasi hanya berbunyi “Pengingat AccuPro”. Setelah aplikasi terbuka, ringkasan menampilkan jenis, tanggal, dan total tanpa nama pelanggan/pemasok. Ketuk notifikasi untuk membuka halaman terkait; PIN/biometrik tetap diminta.</p></div>
          {diagnostics?.permission === 'granted' && <p className="text-xs text-slate-500">{diagnostics.scheduledCount} pengingat terjadwal berikutnya. Pengingat disegarkan saat aplikasi dibuka kembali dan setelah invoice/tagihan berubah.</p>}
        </>}
        {settingsError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700"><FiAlertCircle className="mr-1 inline" aria-hidden />{settingsError}</p>}
        {settingsNotice && <p role="status" className="rounded-xl bg-white p-3 text-xs text-slate-600">{settingsNotice}</p>}
      </section>
    }>
    {error && <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-700"><span><FiAlertCircle className="mr-1 inline" aria-hidden />Pengingat belum bisa dimuat. Coba lagi.</span><Button size="sm" variant="secondary" onClick={refresh}>Coba lagi</Button></div>}
    {isLoading ? <div aria-busy="true" className="grid grid-cols-2 gap-3"><Skeleton className="h-28 rounded-2xl" /><Skeleton className="h-28 rounded-2xl" /></div> : <>
      <div className="grid grid-cols-2 gap-3">
        <InsightCard icon={FiBell} label="Perlu diperhatikan" value={items.length} detail="Jatuh tempo ≤ 7 hari" tone="amber" />
        <InsightCard icon={FiCalendar} label="Total nominal" value={formatRupiah(totalOutstanding)} detail={connected ? 'Sisa tagihan pembukuan' : 'Catatan lama'} tone="blue" />
      </div>
      <p className="text-xs text-slate-500">{connected ? 'Pengingat berasal dari invoice dan tagihan yang juga dipakai pada jurnal serta laporan.' : 'Pratinjau ini hanya menampilkan catatan lama; transaksi baru dicatat di aplikasi pembukuan.'}</p>
      {items.length ? <ul className="space-y-2">{items.map(item => <li key={`${item.kind}-${item.id}`} className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex justify-between gap-2"><p className="min-w-0 truncate text-sm font-semibold">{item.label} · {item.party}</p><span className="shrink-0 text-sm tabular-nums">{formatRupiah(item.outstanding ?? item.amount)}</span></div>
        <p className="text-xs text-slate-500">{item.note || item.description || ''}{item.note || item.description ? ' · ' : ''}{item.due}</p>
        <Link to={item.to} className="text-xs font-semibold text-blue-600 hover:underline">Buka {item.label} →</Link>
      </li>)}</ul> : <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500"><FiCheckCircle className="mx-auto mb-2 h-7 w-7 text-emerald-500" aria-hidden />Belum ada catatan yang jatuh tempo.</div>}
      <Link to="/storage" className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700 hover:underline">Atur cadangan pembukuan <FiClock aria-hidden /></Link>
    </>}
    </Workspace>
  </div>
}

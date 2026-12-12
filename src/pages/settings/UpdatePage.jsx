import { useState } from 'react'
import { FiAlertCircle, FiCheckCircle, FiDownload, FiRefreshCw } from 'react-icons/fi'
import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import FormHelp from '../../components/molecules/FormHelp.jsx'
import Select from '../../components/atoms/Select.jsx'
import Button from '../../components/atoms/Button.jsx'
import { whatsNewFor } from '../../config/whatsNew.js'
import { isRealBackend } from '../../services/tauriBridge.js'
import {
  APP_VERSION, RELEASE_PAGE, checkForUpdate, detectPlatform, isDowngrade, normalizeChannel,
  pickAsset, prepareUpdateInstall, readHighestVersion, readUpdatePrefs, writeUpdatePrefs,
} from '../../services/appUpdate.js'

const SEVERITY_LABEL = { patch: 'Perbaikan kecil', minor: 'Fitur baru', major: 'Pembaruan besar (wajib dipasang)' }

export default function UpdatePage() {
  const [prefs, setPrefs] = useState(() => readUpdatePrefs())
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const platform = detectPlatform()
  const unsupported = platform === 'ios' || platform === 'macos'
  const highest = readHighestVersion()
  const downgrade = isDowngrade(APP_VERSION, highest)
  const canInstall = Boolean(result && result.severity !== 'none' && isRealBackend() && pickAsset(result.release?.assets, platform))

  function changeChannel(event) {
    setPrefs(writeUpdatePrefs({ channel: normalizeChannel(event.target.value) }))
    setResult(null); setNotice(''); setError('')
  }

  async function check() {
    setBusy(true); setError(''); setNotice(''); setResult(null)
    try {
      const next = await checkForUpdate({ channel: prefs.channel })
      setResult(next)
      const saved = writeUpdatePrefs({ lastCheckAt: Date.now(), ...(next.severity === 'major' ? { pendingMajor: next.latest } : {}) })
      setPrefs(saved)
      if (next.severity === 'none') setNotice(`Kamu sudah memakai versi terbaru (${APP_VERSION}).`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function install() {
    if (!result) return
    setBusy(true); setError(''); setNotice('')
    try {
      const name = await prepareUpdateInstall(result, { platform })
      setNotice(`Cadangan sudah dibuat. File ${name} sudah diverifikasi dan mulai diunduh. Pasang file itu untuk memperbarui AccuPro.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return <div className="space-y-4">
    <SettingsHeader dataTour="update-page" title="Pembaruan aplikasi" subtitle="Cek versi baru dan lihat apa yang berubah." />

    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm">Versi yang terpasang: <strong>{APP_VERSION}</strong></p>
      {downgrade && <p role="alert" className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><FiAlertCircle className="mt-0.5 shrink-0" aria-hidden />Aplikasi ini versi lebih lama dari yang pernah dipakai di perangkat ini ({highest}). Pasang versi terbaru agar data tetap aman.</p>}
      {unsupported && <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700">iOS dan macOS belum didukung. AccuPro tersedia untuk Android, Windows, dan Linux.</p>}
      <Select id="update-channel" label="Saluran pembaruan" value={prefs.channel} onChange={changeChannel} disabled={busy}>
        <option value="stable">Stabil (disarankan)</option>
        <option value="beta">Beta (fitur baru lebih awal)</option>
      </Select>
      <FormHelp id="update-channel" />
      <Button onClick={() => void check()} disabled={busy || unsupported} className="w-full sm:w-auto"><FiRefreshCw aria-hidden /> {busy ? 'Memeriksa…' : 'Cek pembaruan sekarang'}</Button>

      {result && result.severity !== 'none' && <div className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/60 p-4">
        <p className="text-sm font-semibold text-slate-900">Versi {result.latest} tersedia · {SEVERITY_LABEL[result.severity]}</p>
        {whatsNewFor(result.latest).length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{whatsNewFor(result.latest).map(item => <li key={item}>{item}</li>)}</ul>}
        {!isRealBackend() && <p className="text-xs text-slate-600">Cadangan otomatis hanya tersedia di aplikasi desktop dan Android. Di browser, buat cadangan dari menu Penyimpanan lalu unduh manual dari halaman rilis.</p>}
        {isRealBackend() && !pickAsset(result.release?.assets, platform) && <p className="text-xs text-slate-600">Belum ada file pembaruan untuk perangkat ini. Lihat halaman rilis.</p>}
        <Button onClick={() => void install()} disabled={busy || !canInstall} className="w-full sm:w-auto"><FiDownload aria-hidden /> Cadangkan data lalu unduh</Button>
      </div>}

      {notice && <p role="status" className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"><FiCheckCircle className="mt-0.5 shrink-0" aria-hidden />{notice}</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <a href={RELEASE_PAGE} target="_blank" rel="noreferrer" className="inline-block text-xs font-semibold text-blue-700 underline-offset-2 hover:underline">Lihat semua rilis di GitHub</a>
    </section>

    <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-bold">Apa yang baru di {APP_VERSION}</h2>
      <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{whatsNewFor(APP_VERSION).map(item => <li key={item}>{item}</li>)}</ul>
    </section>
  </div>
}

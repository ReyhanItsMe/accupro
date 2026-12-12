/**
 * Pemeriksaan pembaruan saat aplikasi dibuka.
 * - Patch: tidak ada notifikasi (bisa dicek di Pengaturan > Pembaruan aplikasi).
 * - Minor: notifikasi biasa (toast).
 * - Major: popup yang tidak bisa ditutup. Hanya di aplikasi desktop dan Android,
 *   karena cadangan otomatis hanya bisa dibuat di sana.
 * - Catatan "Apa yang baru" muncul sekali setelah versi berganti.
 */
import { useEffect, useState } from 'react'
import { FiAlertTriangle, FiX } from 'react-icons/fi'
import { showToast } from '../../hooks/useToast.js'
import Button from '../atoms/Button.jsx'
import { whatsNewFor } from '../../config/whatsNew.js'
import { isRealBackend } from '../../services/tauriBridge.js'
import {
  APP_VERSION, RELEASE_PAGE, backupBeforeUpdate, checkForUpdate, compareVersions, detectPlatform, isDowngrade,
  prepareUpdateInstall, readHighestVersion, readLastRunVersion, readUpdatePrefs, rememberVersion,
  shouldAutoCheck, writeLastRunVersion, writeUpdatePrefs,
} from '../../services/appUpdate.js'

let startupChecked = false

export default function UpdateGate() {
  const [whatsNewOpen, setWhatsNewOpen] = useState(false)
  const [major, setMajor] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (startupChecked) return undefined
    startupChecked = true
    let active = true

    async function run() {
      if (isDowngrade(APP_VERSION, readHighestVersion())) {
        showToast('Versi AccuPro ini lebih lama dari yang pernah dipakai di perangkat ini. Buka Pengaturan > Pembaruan aplikasi.')
      }
      rememberVersion(APP_VERSION)
      const lastRun = readLastRunVersion()
      if (lastRun && lastRun !== APP_VERSION && whatsNewFor(APP_VERSION).length && active) setWhatsNewOpen(true)
      writeLastRunVersion(APP_VERSION)

      let prefs = readUpdatePrefs()
      if (shouldAutoCheck(prefs.lastCheckAt)) {
        try {
          const result = await checkForUpdate({ channel: prefs.channel })
          writeUpdatePrefs({ lastCheckAt: Date.now() })
          if (result.severity === 'major') writeUpdatePrefs({ pendingMajor: result.latest })
          if (result.severity === 'minor' && prefs.lastNotifiedVersion !== result.latest) {
            showToast(`Fitur baru AccuPro ${result.latest} tersedia. Buka Pengaturan > Pembaruan aplikasi.`)
            writeUpdatePrefs({ lastNotifiedVersion: result.latest })
          }
        } catch {
          // Tidak ada internet atau GitHub sedang sibuk: diam saja, dicoba lagi saat aplikasi dibuka berikutnya.
        }
        prefs = readUpdatePrefs()
      }
      if (active && prefs.pendingMajor && compareVersions(APP_VERSION, prefs.pendingMajor) < 0) {
        if (isRealBackend()) setMajor({ latest: prefs.pendingMajor })
        else showToast(`Pembaruan besar AccuPro ${prefs.pendingMajor} tersedia. Pasang dari Pengaturan > Pembaruan aplikasi.`)
      }
    }

    void run()
    return () => { active = false }
  }, [])

  async function installMajor() {
    setBusy(true); setMessage(''); setFailed(false)
    try {
      const channel = readUpdatePrefs().channel
      const result = await checkForUpdate({ channel, current: APP_VERSION })
      const name = await prepareUpdateInstall(result, { platform: detectPlatform() })
      setMessage(`Cadangan sudah dibuat. File ${name} sudah diverifikasi dan mulai diunduh. Pasang file itu untuk melanjutkan.`)
    } catch (error) {
      setFailed(true)
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function backupOnly() {
    setBusy(true); setMessage(''); setFailed(false)
    try {
      await backupBeforeUpdate()
      setMessage('Cadangan data berhasil dibuat.')
    } catch (error) {
      setFailed(true)
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  return <>
    {major && <div role="alertdialog" aria-modal="true" aria-labelledby="major-update-title" aria-describedby="major-update-desc" className="fixed inset-0 z-[70] grid place-items-center bg-slate-900/70 p-4">
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center gap-2 text-amber-700"><FiAlertTriangle aria-hidden /><p className="text-xs font-bold tracking-wide">PEMBARUAN WAJIB</p></div>
        <h2 id="major-update-title" className="text-lg font-bold text-slate-900">AccuPro {major.latest} sudah tersedia</h2>
        <p id="major-update-desc" className="text-sm leading-relaxed text-slate-600">
          Versi ini membawa perubahan besar, jadi pembaruan ini harus dipasang untuk melanjutkan. Sebelum memasang, AccuPro membuat cadangan data otomatis dan memeriksa keaslian file.
        </p>
        {whatsNewFor(major.latest).length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{whatsNewFor(major.latest).map(item => <li key={item}>{item}</li>)}</ul>}
        {message && <p role={failed ? 'alert' : 'status'} className={`rounded-xl p-3 text-sm ${failed ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'}`}>{message}</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          <Button onClick={() => void installMajor()} disabled={busy}>{busy ? 'Memproses…' : 'Cadangkan lalu pasang'}</Button>
          <Button variant="secondary" onClick={() => void backupOnly()} disabled={busy}>Cadangkan data saja</Button>
        </div>
        <a href={RELEASE_PAGE} target="_blank" rel="noreferrer" className="block text-center text-xs font-semibold text-blue-700 underline-offset-2 hover:underline">Lihat catatan rilis</a>
      </div>
    </div>}

    {whatsNewOpen && !major && <div role="dialog" aria-modal="true" aria-labelledby="whats-new-title" className="fixed inset-0 z-[60] grid place-items-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <h2 id="whats-new-title" className="text-lg font-bold text-slate-900">Apa yang baru di {APP_VERSION}</h2>
          <button type="button" aria-label="Tutup" onClick={() => setWhatsNewOpen(false)} className="grid h-9 w-9 place-items-center rounded-full text-slate-600 hover:bg-slate-100"><FiX aria-hidden /></button>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{whatsNewFor(APP_VERSION).map(item => <li key={item}>{item}</li>)}</ul>
        <Button onClick={() => setWhatsNewOpen(false)} className="w-full">Mengerti</Button>
      </div>
    </div>}
  </>
}

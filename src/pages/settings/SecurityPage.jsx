import { useEffect, useState } from 'react'
import Select from '../../components/atoms/Select.jsx'
import { readIdleLockMinutes, writeIdleLockMinutes } from '../../services/idleLock.js'
import { MdFingerprint } from 'react-icons/md'
import { FiCamera, FiLock, FiShield } from 'react-icons/fi'
import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import ConfirmDialog from '../../components/atoms/ConfirmDialog.jsx'
import Switch from '../../components/atoms/Switch.jsx'
import { useSecurity, refreshSecurity, setBiometricSetting } from '../../hooks/useSecurity.js'
import { callBackend, isTauri } from '../../services/tauriBridge.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'
import { readScreenshotBlocked, screenshotControlAvailable, writeScreenshotBlocked } from '../../services/screenshotPolicy.js'

const pinInput = 'mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-500'

function friendlySecurityError(error) {
  const message = String(error?.message ?? '').toLowerCase()
  if (message.includes('invalid_pin') || message.includes('pin invalid') || message.includes('pin salah')) return 'PIN yang dimasukkan salah. Periksa kembali lalu coba lagi.'
  if (message.includes('pin_not_set')) return 'Aktifkan PIN terlebih dahulu, lalu coba lagi.'
  if (message.includes('biometric') || message.includes('biometrik') || message.includes('keystore')) return 'Biometrik belum bisa digunakan. Pastikan sidik jari atau wajah sudah diatur di Setelan HP. PIN tetap bisa dipakai.'
  return 'Perubahan belum berhasil. Periksa isian dan coba lagi.'
}
export default function SecurityPage() {
  const [idleMinutes, setIdleMinutes] = useState(() => readIdleLockMinutes())
  const { status, setup, lock } = useSecurity()
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [oldPin, setOldPin] = useState('')
  const [bioPin, setBioPin] = useState('')
  const [removePin, setRemovePin] = useState('')
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [screenshotAvailable] = useState(() => screenshotControlAvailable())
  const [screenshotBlocked, setScreenshotBlocked] = useState(true)
  const [screenshotBusy, setScreenshotBusy] = useState(false)
  const [screenshotError, setScreenshotError] = useState('')
  useEffect(() => {
    if (!screenshotAvailable) return undefined
    let cancelled = false
    readScreenshotBlocked().then(value => { if (!cancelled) setScreenshotBlocked(value) }).catch(() => {})
    return () => { cancelled = true }
  }, [screenshotAvailable])
  async function changeScreenshotBlock(blocked) {
    setScreenshotBusy(true); setScreenshotError('')
    try { setScreenshotBlocked(await writeScreenshotBlocked(blocked)) }
    catch { setScreenshotError('Pengaturan screenshot belum bisa diubah. Coba lagi.') }
    finally { setScreenshotBusy(false) }
  }
  const configured = status?.configured === true

  async function savePin(event) {
    event.preventDefault()
    setError(''); setNotice('')
    if (!/^\d{6,12}$/.test(newPin)) { setError('PIN harus 6–12 angka.'); return }
    if (!configured && newPin !== confirmPin) { setError('Konfirmasi PIN tidak sama.'); return }
    setBusy(true)
    try {
      if (configured) {
        await callBackend('change_pin', { old_pin: oldPin, new_pin: newPin })
        await refreshSecurity()
        setNotice('PIN berhasil diganti.')
      } else {
        // The security route displays the one-time recovery code before re-entering the app.
        await setup(newPin)
      }
      setOldPin(''); setNewPin(''); setConfirmPin('')
    } catch (err) { setError(friendlySecurityError(err)); void refreshSecurity().catch(() => {}) }
    finally { setBusy(false) }
  }
  async function toggleBio() {
    setBusy(true); setError(''); setNotice('')
    try {
      const enabled = !status?.biometric_enabled
      await setBiometricSetting(bioPin, enabled)
      await refreshSecurity(); setBioPin('')
      setNotice(enabled ? 'Sidik jari atau wajah berhasil diaktifkan. PIN tetap bisa digunakan.' : 'Akses sidik jari atau wajah dimatikan. PIN tetap bisa digunakan.')
    } catch (err) { setError(friendlySecurityError(err)); void refreshSecurity().catch(() => {}) }
    finally { setBusy(false) }
  }
  async function disable() {
    setBusy(true); setError(''); setNotice('')
    try {
      await callBackend('disable_pin', { pin: removePin })
      await refreshSecurity()
      setNotice('PIN dan sidik jari/wajah dinonaktifkan. Aplikasi tidak akan meminta PIN saat dibuka.')
    } catch (err) { setError(friendlySecurityError(err)); void refreshSecurity().catch(() => {}) }
    finally { setBusy(false); setRemovePin(''); setRemoving(false) }
  }
  return <div className="space-y-4">
    <SettingsHeader dataTour="security-page" title="Keamanan perangkat" subtitle="Opsional: aktifkan PIN dan biometrik hanya jika kamu menginginkannya." />
    <section className="rounded-2xl border border-blue-100 bg-white p-5 text-sm shadow-sm">
      <h2 className="flex flex-wrap items-center gap-2 font-bold"><FiShield className="text-blue-600" aria-hidden /> Status aplikasi</h2>
      <p className="mt-3">PIN: <strong>{configured ? 'Aktif' : 'Nonaktif (opsional)'}</strong> · Biometrik: <strong>{status?.biometric_enabled ? 'Aktif' : 'Nonaktif'}</strong></p>
      {!configured && <p className="mt-3 rounded-xl bg-blue-50 p-3 text-xs text-blue-800">Tanpa PIN, aplikasi langsung terbuka. Kamu dapat mengaktifkan keamanan kapan saja di halaman ini.</p>}
    </section>
    <form onSubmit={savePin} noValidate className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="flex flex-wrap items-center gap-2 font-bold"><FiLock className="text-blue-600" aria-hidden /> {configured ? 'Ganti PIN' : 'Aktifkan PIN (opsional)'}</h2><FormHelp id="security" />
      <p className="text-xs text-slate-600">{configured ? 'Gunakan PIN sekarang untuk menggantinya.' : 'Jika diaktifkan, PIN akan diminta saat aplikasi dibuka atau setelah dikunci. Kode pemulihan akan ditampilkan satu kali setelah PIN diaktifkan.'}</p>
      {configured && <label className="block text-sm">PIN saat ini<input required type="password" inputMode="numeric" autoComplete="off" value={oldPin} onChange={e => setOldPin(e.target.value)} className={pinInput} /></label>}
      <label className="block text-sm">PIN {configured ? 'baru' : 'pilihanmu'} (6–12 angka)<input required type="password" inputMode="numeric" pattern="[0-9]{6,12}" autoComplete="off" value={newPin} onChange={e => setNewPin(e.target.value)} className={pinInput} /></label>
      {!configured && <label className="block text-sm">Ulangi PIN<input required type="password" inputMode="numeric" pattern="[0-9]{6,12}" autoComplete="off" value={confirmPin} onChange={e => setConfirmPin(e.target.value)} className={pinInput} /></label>}
      <button disabled={busy} className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{configured ? 'Simpan PIN baru' : 'Aktifkan PIN'}</button>
    </form>
    {screenshotAvailable && <section aria-labelledby="screenshot-title" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 id="screenshot-title" className="flex flex-wrap items-center gap-2 font-bold"><FiCamera className="text-blue-600" aria-hidden /> Screenshot dan rekaman layar</h2>
      <label className="flex cursor-pointer items-center justify-between gap-3">
        <span className="text-sm"><strong className="block">Blokir screenshot</strong><span className="text-xs text-slate-600">Aktif: AccuPro tidak bisa di-screenshot, direkam, atau tampil di pratinjau aplikasi terbaru. Matikan untuk mengambil screenshot laporan.</span></span>
        <Switch label="Blokir screenshot" checked={screenshotBlocked} disabled={screenshotBusy} onChange={event => void changeScreenshotBlock(event.target.checked)} />
      </label>
      {!screenshotBlocked && <p role="status" className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Screenshot diizinkan. Data di layar, termasuk saldo dan data pegawai, bisa terlihat orang lain atau tampil di pratinjau aplikasi terbaru. Aktifkan lagi setelah selesai.</p>}
      {screenshotError && <p role="alert" className="text-xs text-red-700">{screenshotError}</p>}
    </section>}
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="flex flex-wrap items-center gap-2 font-bold"><MdFingerprint className="text-blue-600" aria-hidden /> Biometrik</h2>
      <p className="text-xs text-slate-600">Jika diaktifkan, verifikasi sidik jari atau wajah akan muncul otomatis saat AccuPro dibuka kembali setelah terkunci. Pilih “Gunakan PIN” pada layar biometrik jika ingin masuk dengan PIN. Jika sidik jari atau wajah di HP berubah, masuk dengan PIN lalu aktifkan lagi. Biometrik hanya membantu membuka aplikasi; tidak dipakai untuk menyetujui transaksi.</p>
      {configured && <><label className="block text-sm">PIN saat ini<input type="password" inputMode="numeric" autoComplete="off" value={bioPin} onChange={e => setBioPin(e.target.value)} className={pinInput} /></label><button type="button" disabled={busy || !bioPin || !isTauri()} onClick={toggleBio} className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700 disabled:opacity-50">{status?.biometric_enabled ? 'Nonaktifkan biometrik' : 'Aktifkan biometrik'}</button></>}
      {!configured && <p className="text-xs text-slate-500">Aktifkan PIN terlebih dahulu jika ingin menggunakan biometrik.</p>}
      {!isTauri() && <p className="text-xs text-slate-500">Biometrik tidak tersedia di browser/Termux.</p>}
    </section>
    {configured && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-bold">Kunci otomatis</h2>
      <p className="text-xs text-slate-600">Aplikasi terkunci sendiri jika tidak dipakai selama waktu ini. Sentuhan, ketikan, dan gulir dihitung sebagai pemakaian.</p>
      <Select id="idle-lock-minutes" label="Kunci setelah tidak dipakai" value={String(idleMinutes)} onChange={event => setIdleMinutes(writeIdleLockMinutes(event.target.value))}>
        <option value="0">Jangan kunci otomatis</option>
        <option value="1">1 menit</option>
        <option value="5">5 menit</option>
        <option value="15">15 menit</option>
        <option value="30">30 menit</option>
      </Select>
      <FormHelp id="idle-lock" />
    </section>}
    {configured && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-bold">Kontrol kunci</h2>
      <button type="button" onClick={() => void lock().catch(err => setError(err.message))} className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700">Kunci aplikasi sekarang</button>
      <p className="text-xs text-slate-600">Menonaktifkan PIN juga menonaktifkan biometrik. Konfirmasikan dengan PIN saat ini; kode pemulihan lama tidak berlaku lagi.</p>
      <label className="block text-sm">PIN saat ini untuk menonaktifkan<input type="password" inputMode="numeric" autoComplete="off" value={removePin} onChange={e => setRemovePin(e.target.value)} className={pinInput} /></label>
      <button type="button" disabled={busy || !removePin} onClick={() => setRemoving(true)} className="rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-700 disabled:opacity-50">Nonaktifkan PIN dan biometrik</button>
    </section>}
    {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <p className="text-xs text-amber-800">PIN dan sidik jari/wajah membatasi siapa yang dapat membuka aplikasi. Untuk memindahkan pembukuan ke HP lain, gunakan file cadangan dan kode pemulihannya; simpan keduanya di tempat terpisah. Jangan hapus aplikasi sebelum memastikan cadangan berhasil dibuat dan dapat dibuka.</p>
    {removing && <ConfirmDialog title="Nonaktifkan keamanan aplikasi?" description="PIN dan biometrik akan dihapus. Setelah itu aplikasi langsung terbuka tanpa PIN. Data pembukuan tidak akan dihapus." confirmLabel="Ya, nonaktifkan" danger busy={busy} onClose={() => setRemoving(false)} onConfirm={disable} />}
  </div>
}

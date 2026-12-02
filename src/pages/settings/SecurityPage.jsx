import { useState } from 'react'
import { MdFingerprint } from 'react-icons/md'
import { FiLock, FiShield } from 'react-icons/fi'
import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import ConfirmDialog from '../../components/atoms/ConfirmDialog.jsx'
import { useLicense } from '../../hooks/useLicense.js'
import { useSecurity, refreshSecurity, setBiometricSetting } from '../../hooks/useSecurity.js'
import { callBackend, isTauri } from '../../services/tauriBridge.js'

const pinInput = 'mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-500'
export default function SecurityPage() {
  const { status: license } = useLicense()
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
    } catch (err) { setError(err.message); void refreshSecurity().catch(() => {}) }
    finally { setBusy(false) }
  }
  async function toggleBio() {
    setBusy(true); setError(''); setNotice('')
    try {
      await setBiometricSetting(bioPin, !status?.biometric_enabled)
      await refreshSecurity(); setBioPin(''); setNotice('Pengaturan biometrik tersimpan.')
    } catch (err) { setError(err.message); void refreshSecurity().catch(() => {}) }
    finally { setBusy(false) }
  }
  async function disable() {
    setBusy(true); setError(''); setNotice('')
    try {
      await callBackend('disable_pin', { pin: removePin })
      await refreshSecurity()
      setNotice('PIN dan biometrik dinonaktifkan. Aplikasi tidak meminta PIN saat dibuka.')
    } catch (err) { setError(err.message); void refreshSecurity().catch(() => {}) }
    finally { setBusy(false); setRemovePin(''); setRemoving(false) }
  }
  return <div className="space-y-4">
    <SettingsHeader title="Keamanan perangkat" subtitle="Opsional: aktifkan PIN dan biometrik hanya jika kamu menginginkannya." />
    <section className="rounded-2xl border border-blue-100 bg-white p-5 text-sm shadow-sm">
      <h2 className="flex items-center gap-2 font-bold"><FiShield className="text-blue-600" aria-hidden /> Lisensi & perangkat</h2>
      <p className="mt-3">Device ID: <strong>{license?.device_id || '—'}</strong></p>
      <p>Status lisensi: <strong>{license?.status || '—'}</strong></p>
      <p>PIN: <strong>{configured ? 'Aktif' : 'Nonaktif (opsional)'}</strong> · Biometrik: <strong>{status?.biometric_enabled ? 'Aktif' : 'Nonaktif'}</strong></p>
      {!configured && <p className="mt-3 rounded-xl bg-blue-50 p-3 text-xs text-blue-800">Tanpa PIN, lisensi aktif langsung membuka aplikasi. Kamu dapat mengaktifkan keamanan kapan saja di halaman ini.</p>}
    </section>
    <form onSubmit={savePin} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="flex items-center gap-2 font-bold"><FiLock className="text-blue-600" aria-hidden /> {configured ? 'Ganti PIN' : 'Aktifkan PIN (opsional)'}</h2>
      <p className="text-xs text-slate-600">{configured ? 'Gunakan PIN sekarang untuk menggantinya.' : 'Jika diaktifkan, PIN akan diminta saat aplikasi dibuka atau setelah dikunci. Kode pemulihan akan ditampilkan satu kali setelah aktivasi.'}</p>
      {configured && <label className="block text-sm">PIN saat ini<input required type="password" inputMode="numeric" autoComplete="off" value={oldPin} onChange={e => setOldPin(e.target.value)} className={pinInput} /></label>}
      <label className="block text-sm">PIN {configured ? 'baru' : 'pilihanmu'} (6–12 angka)<input required type="password" inputMode="numeric" pattern="[0-9]{6,12}" autoComplete="off" value={newPin} onChange={e => setNewPin(e.target.value)} className={pinInput} /></label>
      {!configured && <label className="block text-sm">Ulangi PIN<input required type="password" inputMode="numeric" pattern="[0-9]{6,12}" autoComplete="off" value={confirmPin} onChange={e => setConfirmPin(e.target.value)} className={pinInput} /></label>}
      <button disabled={busy} className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{configured ? 'Simpan PIN baru' : 'Aktifkan PIN'}</button>
    </form>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="flex items-center gap-2 font-bold"><MdFingerprint className="text-blue-600" aria-hidden /> Biometrik</h2>
      <p className="text-xs text-slate-600">Biometrik Android kuat bersifat opsional dan hanya dapat diaktifkan setelah PIN serta verifikasi perangkat berhasil. Prompt memakai operasi kriptografis per-pemakaian pada kunci Android Keystore; PIN tetap tersedia sebagai fallback. Perubahan biometrik yang membatalkan kunci memerlukan masuk dengan PIN lalu mengaktifkan ulang. Saat ini biometrik hanya membuka gate aplikasi, bukan meminta konfirmasi untuk setiap aksi sensitif.</p>
      {configured && <><label className="block text-sm">PIN saat ini<input type="password" inputMode="numeric" autoComplete="off" value={bioPin} onChange={e => setBioPin(e.target.value)} className={pinInput} /></label><button type="button" disabled={busy || !bioPin || !isTauri()} onClick={toggleBio} className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700 disabled:opacity-50">{status?.biometric_enabled ? 'Nonaktifkan biometrik' : 'Aktifkan biometrik'}</button></>}
      {!configured && <p className="text-xs text-slate-500">Aktifkan PIN terlebih dahulu jika ingin menggunakan biometrik.</p>}
      {!isTauri() && <p className="text-xs text-slate-500">Biometrik tidak tersedia di browser/Termux.</p>}
    </section>
    {configured && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-bold">Kontrol kunci</h2>
      <button type="button" onClick={() => void lock().catch(err => setError(err.message))} className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700">Kunci aplikasi sekarang</button>
      <p className="text-xs text-slate-600">Menonaktifkan PIN juga menonaktifkan biometrik. Konfirmasikan dengan PIN saat ini; kode pemulihan lama tidak berlaku lagi.</p>
      <label className="block text-sm">PIN saat ini untuk menonaktifkan<input type="password" inputMode="numeric" autoComplete="off" value={removePin} onChange={e => setRemovePin(e.target.value)} className={pinInput} /></label>
      <button type="button" disabled={busy || !removePin} onClick={() => setRemoving(true)} className="rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-700 disabled:opacity-50">Nonaktifkan PIN dan biometrik</button>
    </section>}
    {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <p className="text-xs text-amber-800">PIN/biometrik opsional membatasi akses UI, bukan kunci enkripsi database. Di Android, file SQLite dan backup lokal terenkripsi memakai kunci terpisah yang dibungkus Keystore; ekspor portabel .apbak memakai kode pemulihan sendiri. Screenshot, rekaman layar, dan pratinjau recent-app diblokir saat activity Android terlihat. Simpan kode pemulihan di tempat aman—kehilangan kunci perangkat tanpa backup portabel dapat membuat data tidak dapat dipulihkan.</p>
    {removing && <ConfirmDialog title="Nonaktifkan keamanan aplikasi?" description="PIN dan biometrik akan dihapus. Setelah itu lisensi aktif dapat langsung membuka aplikasi tanpa PIN. Data pembukuan tidak akan dihapus." confirmLabel="Ya, nonaktifkan" danger busy={busy} onClose={() => setRemoving(false)} onConfirm={disable} />}
  </div>
}

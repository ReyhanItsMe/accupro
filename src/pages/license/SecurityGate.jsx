import { MdFingerprint } from 'react-icons/md'
import { useCallback, useEffect, useRef, useState } from 'react'
import { FiLock, FiShield, FiCopy, FiAlertCircle } from 'react-icons/fi'
import logo from '../../assets/logo/accupro-logo-horizontal.png'
import wallpaper from '../../assets/backgrounds/finance-wallpaper.webp'
import { useSecurity } from '../../hooks/useSecurity.js'
import { isTauri } from '../../services/tauriBridge.js'

function friendlyGateError(error) {
  const message = String(error?.message ?? '').toUpperCase()
  if (message.includes('INVALID_RECOVERY')) return 'Kode pemulihan tidak cocok. Periksa kembali lalu coba lagi.'
  if (message.includes('INVALID_PIN') || message.includes('PIN INVALID')) return 'PIN salah. Periksa kembali lalu coba lagi.'
  if (message.includes('RATE_LIMITED')) return 'Terlalu banyak percobaan. Tunggu sebentar atau gunakan kode pemulihan.'
  if (message.includes('BIOMETRIC') || message.includes('BIOMETRIK')) return 'Tidak berhasil membuka dengan sidik jari/wajah. Kamu bisa masuk dengan PIN.'
  return 'AccuPro belum bisa dibuka. Coba lagi atau pulihkan akses dengan kode pemulihan.'
}

export default function SecurityGate() {
  const { status, error: backendError, recoveryCode, setup, unlock, recover, biometric, acknowledgeRecovery } = useSecurity()
  const [pin, setPin] = useState('')
  const [confirm, setConfirm] = useState('')
  const [code, setCode] = useState('')
  const [mode, setMode] = useState('pin')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const autoBiometricAttempted = useRef(false)
  const configured = status?.configured
  async function submit(event) {
    event.preventDefault(); setError('')
    if (!/^\d{6,12}$/.test(pin)) { setError('PIN harus 6–12 angka.'); return }
    if ((!configured || mode === 'recover') && pin !== confirm) { setError('Konfirmasi PIN tidak sama.'); return }
    setBusy(true)
    try {
      if (!configured) await setup(pin)
      else if (mode === 'recover') await recover(code.trim(), pin)
      else await unlock(pin)
      setPin(''); setConfirm(''); setCode('')
    } catch (e) { setError(friendlyGateError(e)) }
    finally { setBusy(false) }
  }
  const fingerprint = useCallback(async () => {
    setError(''); setBusy(true)
    try { await biometric() }
    catch (e) {
      if (e?.code === 'PIN_FALLBACK_SELECTED') { setError(''); return }
      setError(friendlyGateError(e))
    } finally { setBusy(false) }
  }, [biometric])
  const biometricAutoEnabled = Boolean(configured && status?.biometric_enabled && isTauri() && mode === 'pin' && !recoveryCode)
  useEffect(() => {
    if (!biometricAutoEnabled || autoBiometricAttempted.current) return
    let active = true
    const attemptWhenVisible = () => {
      if (!active || autoBiometricAttempted.current || document.visibilityState !== 'visible') return
      autoBiometricAttempted.current = true
      document.removeEventListener('visibilitychange', attemptWhenVisible)
      void fingerprint()
    }
    if (document.visibilityState === 'visible') attemptWhenVisible()
    else document.addEventListener('visibilitychange', attemptWhenVisible)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', attemptWhenVisible)
    }
  }, [biometricAutoEnabled, fingerprint])
  return <div className="min-h-dvh bg-[#f8faff] text-slate-900">
    <header className="border-b border-slate-200 bg-white pt-[var(--app-safe-top)]"><div className="mx-auto flex h-16 max-w-3xl items-center px-4"><img src={logo} alt="AccuPro" className="h-9 w-auto" /></div></header>
    <main className="mx-auto max-w-xl space-y-4 px-4 pt-6 pb-[calc(3rem+var(--app-safe-bottom))]">
      <div className="relative isolate overflow-hidden rounded-[1.6rem] border border-blue-100 p-6 shadow-sm"><img src={wallpaper} alt="" aria-hidden className="absolute inset-0 -z-20 h-full w-full object-cover" /><div className="absolute inset-0 -z-10 bg-white/75" /><span className="inline-flex rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-blue-700">KEAMANAN LOKAL</span><h1 className="mt-5 text-2xl font-bold">{recoveryCode ? 'Simpan kode pemulihan' : !configured ? 'Buat PIN AccuPro' : mode === 'recover' ? 'Pulihkan PIN' : 'Buka AccuPro'}</h1><p className="mt-2 text-sm text-slate-600">{recoveryCode ? 'Kode ini hanya ditampilkan sekali. Simpan di tempat aman, terpisah dari HP.' : !configured ? 'Buat PIN untuk mengunci pembukuan setiap kali aplikasi dibuka.' : biometricAutoEnabled ? 'Saat AccuPro dibuka kembali, verifikasi sidik jari atau wajah akan muncul otomatis. Pilih “Gunakan PIN” pada layar biometrik jika ingin masuk dengan PIN.' : 'Lisensi aktif. Verifikasi keamanan untuk membuka pembukuan.'}</p></div>
      <section className="rounded-[1.6rem] border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        {recoveryCode ? <div className="space-y-4"><div className="rounded-xl border border-blue-100 bg-blue-50 p-4"><p className="text-xs font-bold text-blue-700">KODE PEMULIHAN · SIMPAN SEKARANG</p><code data-selectable="true" className="mt-3 block select-all break-all text-lg font-bold tracking-wide text-blue-950">{recoveryCode}</code></div><button type="button" onClick={() => navigator.clipboard.writeText(recoveryCode).catch(() => setError('Salin manual kode di atas.'))} className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700"><FiCopy aria-hidden /> Salin kode</button><p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">Kode pemulihan diperlukan saat PIN terlupa. PIN/kode ini tidak menggantikan lisensi. Jangan kirim ke admin.</p><button type="button" onClick={acknowledgeRecovery} className="w-full rounded-xl bg-blue-600 p-3 text-sm font-bold text-white">Saya sudah menyimpan kode →</button></div>
          : <form onSubmit={submit} noValidate className="space-y-4"><div className="flex items-center gap-2 text-blue-700"><FiLock aria-hidden /><h2 className="font-bold">{!configured ? 'Atur PIN' : mode === 'recover' ? 'Kode pemulihan' : 'Masukkan PIN'}</h2></div>
            {mode === 'recover' && configured && <label className="block text-sm font-medium">Kode pemulihan<input required value={code} onChange={e => setCode(e.target.value)} autoCapitalize="off" spellCheck={false} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 font-mono text-sm outline-none focus:border-blue-500" placeholder="Kode 24 karakter" /></label>}
            <label className="block text-sm font-medium">{!configured || mode === 'recover' ? 'PIN baru' : 'PIN'}<input required type="password" inputMode="numeric" pattern="[0-9]{6,12}" minLength={6} maxLength={12} autoComplete="off" value={pin} onChange={e => setPin(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-base tracking-widest outline-none focus:border-blue-500" placeholder="6–12 angka" /></label>
            {(!configured || mode === 'recover') && <label className="block text-sm font-medium">Ulangi PIN<input required type="password" inputMode="numeric" minLength={6} maxLength={12} autoComplete="off" value={confirm} onChange={e => setConfirm(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-base tracking-widest outline-none focus:border-blue-500" /></label>}
            {status?.retry_after_seconds > 0 && mode !== 'recover' && <p className="text-xs text-amber-800">Tunggu {status.retry_after_seconds} detik sebelum mencoba lagi.</p>}
            <button type="submit" disabled={busy || (status?.retry_after_seconds > 0 && mode !== 'recover')} className="w-full rounded-xl bg-blue-600 p-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Memverifikasi…' : !configured ? 'Buat PIN' : mode === 'recover' ? 'Pulihkan akses' : 'Buka aplikasi'}</button>
            {configured && mode === 'pin' && status?.biometric_enabled && isTauri() && <button type="button" disabled={busy} onClick={fingerprint} className="flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm font-semibold text-blue-700"><MdFingerprint aria-hidden /> Gunakan biometrik</button>}
            {configured && <button type="button" onClick={() => { setMode(mode === 'recover' ? 'pin' : 'recover'); setError(''); setPin(''); setConfirm('') }} className="w-full text-center text-xs font-semibold text-blue-700">{mode === 'recover' ? 'Kembali ke PIN' : 'Lupa PIN? Gunakan kode pemulihan'}</button>}
          </form>}
        {(error || backendError) && <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700"><FiAlertCircle className="shrink-0" aria-hidden />{error || backendError}</p>}
      </section>
      <p className="flex justify-center gap-2 text-center text-xs text-slate-500"><FiShield aria-hidden /> PIN dan sidik jari/wajah menjaga akses ke aplikasi. Simpan kode pemulihan di tempat aman dan terpisah dari HP.</p>
    </main>
  </div>
}

import { Browser } from '@capacitor/browser'
import { useState } from 'react'
import { FiArrowRight, FiCheck, FiCopy, FiMessageCircle, FiSmartphone, FiAlertCircle } from 'react-icons/fi'
import { useLicense } from '../../hooks/useLicense.js'
import { isTauri } from '../../services/tauriBridge.js'

const labels = {
  UNACTIVATED: 'Lisensi belum diaktifkan.',
  INVALID: 'Lisensi tidak valid atau kunci publik build belum dikonfigurasi.',
  CLOCK_TAMPERED: 'Jam perangkat terdeteksi mundur. Atur waktu yang benar lalu coba lagi.',
  EXPIRED: 'Masa langganan telah berakhir. Data keuangan tetap tersimpan.',
}
const admin = (import.meta.env.VITE_ADMIN_WHATSAPP || '').replace(/[^0-9]/g, '')

export default function LicenseActivation({ renewal = false }) {
  const { status, error: backendError, activate } = useLicense()
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const device = status?.device_id ?? ''
  const message = encodeURIComponent(`Halo admin AccuPro, saya ingin ${renewal ? 'memperpanjang' : 'mengaktifkan'} langganan bulanan. Device ID saya: ${device}`)
  const wa = admin && device ? `https://wa.me/${admin}?text=${message}` : ''

  async function submit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try { await activate(token.trim()); setToken('') }
    catch (e) { setError(e.message || 'Token lisensi tidak valid.') }
    finally { setBusy(false) }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(device); setCopied(true); setError('') }
    catch { setError('Gagal menyalin. Salin Device ID secara manual.') }
  }
  async function contact(event) {
    if (!wa || !isTauri()) return
    event.preventDefault()
    try { await Browser.open({ url: wa }) }
    catch { window.open(wa, '_blank', 'noopener,noreferrer') }
  }

  return <div className="space-y-5">
    <div>
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-600"><FiSmartphone className="text-blue-600" aria-hidden /> Device ID perangkat ini</div>
      <div className="flex min-w-0 items-center gap-2 rounded-2xl border border-blue-100 bg-blue-50/80 p-3 sm:p-4">
        <code data-selectable="true" className="min-w-0 flex-1 select-all overflow-x-auto whitespace-nowrap font-mono text-base font-bold tracking-wide text-blue-900 sm:text-lg">{device || 'Memuat…'}</code>
        <button type="button" onClick={copy} disabled={!device} aria-label="Salin Device ID" className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 text-xs font-semibold text-blue-700 shadow-sm transition hover:bg-blue-50 active:scale-[.98] disabled:opacity-50">
          {copied ? <FiCheck aria-hidden /> : <FiCopy aria-hidden />}{copied ? 'Tersalin' : 'Salin'}
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-slate-500">Kirim ID ini ke admin untuk memperoleh token {renewal ? 'perpanjangan' : 'aktivasi'}.</p>
    </div>

    {wa ? <a href={wa} onClick={contact} target="_blank" rel="noreferrer" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 active:scale-[.99]"><FiMessageCircle className="h-5 w-5" aria-hidden /> Hubungi admin via WhatsApp <FiArrowRight className="h-4 w-4" aria-hidden /></a>
      : <p className="rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">Nomor admin belum diatur. Isi VITE_ADMIN_WHATSAPP saat build untuk menampilkan tombol WhatsApp.</p>}

    <form onSubmit={submit} noValidate className="space-y-3 border-t border-slate-100 pt-5">
      <div><label htmlFor="license-token" className="block text-sm font-semibold text-slate-800">{renewal ? 'Token perpanjangan' : 'Token lisensi'}</label><p className="mt-0.5 text-xs text-slate-500">Tempel token lengkap dari admin. Verifikasi dilakukan secara offline.</p></div>
      <textarea id="license-token" rows={3} maxLength={4096} value={token} onChange={e => setToken(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="Tempel token lisensi di sini…" className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 outline-none transition placeholder:font-sans placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100" />
      <button type="submit" disabled={busy || !token.trim()} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-blue-900/10 transition hover:bg-blue-700 active:scale-[.99] disabled:cursor-not-allowed disabled:opacity-50">
        {busy ? 'Memverifikasi…' : renewal ? 'Aktifkan perpanjangan' : 'Aktifkan lisensi'} {!busy && <FiArrowRight aria-hidden />}
      </button>
    </form>

    {(error || backendError) && <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><FiAlertCircle className="mt-0.5 shrink-0" aria-hidden /> {error || backendError}</p>}
    {!renewal && !error && !backendError && <p className="text-center text-xs text-slate-500">{labels[status?.status] ?? 'Token diverifikasi di perangkat ini tanpa koneksi internet.'}</p>}
  </div>
}

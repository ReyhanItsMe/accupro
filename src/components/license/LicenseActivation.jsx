import { useState } from 'react'
import { useLicense } from '../../hooks/useLicense.js'
import { isTauri } from '../../services/tauriBridge.js'

const labels = {
  UNACTIVATED: 'Lisensi belum diaktifkan.', INVALID: 'Lisensi tidak valid atau kunci publik build belum dikonfigurasi.',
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
    event.preventDefault(); setError(''); setBusy(true)
    try { await activate(token.trim()); setToken('') }
    catch (e) { setError(e.message || 'Token lisensi tidak valid.') }
    finally { setBusy(false) }
  }
  async function copy() { try { await navigator.clipboard.writeText(device); setCopied(true) } catch { setError('Gagal menyalin. Salin Device ID secara manual.') } }
  async function contact(event) {
    if (!wa || !isTauri()) return
    event.preventDefault()
    try { const { openUrl } = await import('@tauri-apps/plugin-opener'); await openUrl(wa) }
    catch { window.open(wa, '_blank', 'noopener,noreferrer') }
  }
  return <div className="space-y-6">
    {!renewal && <div className="border-l-2 border-lime-400 pl-4"><span className="text-xs font-bold tracking-[.26em] text-lime-300 uppercase">01 / Identitas perangkat</span><h2 className="mt-2 text-2xl font-semibold tracking-tight">Satu perangkat.<br />Satu lisensi.</h2></div>}
    <div className="border border-white/15 bg-white/5 p-4"><p className="text-[11px] tracking-[.18em] text-slate-400 uppercase">Device ID</p><div className="mt-2 flex items-center justify-between gap-3"><code className="select-all text-lg font-semibold tracking-widest text-white">{device || 'Memuat…'}</code><button type="button" onClick={copy} disabled={!device} className="border border-white/30 px-3 py-2 text-xs font-semibold hover:bg-white/10 disabled:opacity-40">{copied ? 'Tersalin' : 'Salin'}</button></div></div>
    {wa ? <a href={wa} onClick={contact} target="_blank" rel="noreferrer" className="block bg-lime-300 px-4 py-3 text-center text-sm font-bold text-slate-950 hover:bg-lime-200">Hubungi admin via WhatsApp ↗</a> : <p className="text-xs text-amber-200">Nomor admin belum diatur. Isi VITE_ADMIN_WHATSAPP saat build untuk menampilkan tombol WhatsApp.</p>}
    <form onSubmit={submit} className="space-y-3"><label htmlFor="license-token" className="block text-xs font-bold tracking-[.18em] text-slate-300 uppercase">{renewal ? 'Token perpanjangan' : 'Tempel token lisensi'}</label><textarea id="license-token" rows={4} required value={token} onChange={e => setToken(e.target.value)} placeholder="eyJsaWNlbnNlX2lk..." className="w-full resize-y border border-white/20 bg-slate-900 p-3 font-mono text-xs text-white outline-none focus:border-lime-300" /><button type="submit" disabled={busy || !token.trim()} className="w-full bg-white px-4 py-3 text-sm font-bold text-slate-950 hover:bg-slate-200 disabled:opacity-50">{busy ? 'Memverifikasi…' : renewal ? 'Aktifkan perpanjangan →' : 'Aktifkan lisensi →'}</button></form>
    {(error || backendError) && <p role="alert" className="border-l-2 border-red-400 pl-3 text-sm text-red-200">{error || backendError}</p>}
    {!renewal && <p className="text-sm text-slate-400">{labels[status?.status] ?? 'Token diverifikasi secara offline di perangkat ini.'}</p>}
  </div>
}

/** Keamanan akun: status jujur; fitur kredensial butuh native + auth. */
import { useState } from 'react'
import { FiShield, FiKey, FiLink, FiUser, FiLock } from 'react-icons/fi'
import { MdFingerprint } from 'react-icons/md'
import Button from '../../components/atoms/Button.jsx'
import Input from '../../components/atoms/Input.jsx'
import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { showToast } from '../../hooks/useToast.js'

const future = [
  { icon: MdFingerprint, label: 'Kunci biometrik', explanation: 'Gunakan sidik jari/wajah dari sistem operasi (bukan gambar sidik jari di browser).' },
  { icon: FiKey, label: 'PIN aplikasi', explanation: 'PIN harus diverifikasi dan disimpan aman oleh Rust; tidak disimpan plaintext di localStorage.' },
  { icon: FiLink, label: 'Tautkan akun', explanation: 'Hubungkan Google/Email/OTP setelah autentikasi sungguhan tersedia.' },
]
export default function SecurityPage() {
  const { user, signIn } = useAuth()
  const [name, setName] = useState(user?.name ?? '')
  const [error, setError] = useState('')
  function save(event) {
    event.preventDefault()
    if (!name.trim()) { setError('Nama tampilan tidak boleh kosong.'); return }
    try { signIn({ ...user, name: name.trim() }); setError(''); showToast('Nama tampilan disimpan') }
    catch { setError('Sesi browser tidak bisa disimpan.') }
  }
  return <div className="space-y-4">
    <SettingsHeader title="Keamanan Akun" subtitle="Profil lokal dan status pengamanan." />
    <div className="rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">Login saat ini adalah <strong>sesi demo</strong>, bukan autentikasi Google/Email/OTP nyata. Jangan memasukkan PIN atau data sensitif.</div>
    <form onSubmit={save} noValidate className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiUser className="text-blue-700" aria-hidden /><h2 className="font-semibold">Status akun: Demo lokal</h2></div>
      <p className="text-xs text-slate-500">Metode tombol login: {user?.method || 'tidak diketahui'} · Belum terverifikasi</p>
      <Input label="Nama tampilan" id="account-name" value={name} onChange={e => setName(e.target.value)} maxLength={60} />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <Button type="submit" size="sm">Simpan nama</Button>
    </form>
    <section className="space-y-2" aria-label="Pengamanan yang direncanakan">
      {future.map(({ icon: Icon, label, explanation }) => <div key={label} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden /><div className="min-w-0"><h3 className="text-sm font-semibold">{label}</h3><p className="mt-1 text-xs text-slate-500">{explanation}</p><span className="mt-2 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">Belum tersedia</span></div></div>)}
    </section>
    <p className="flex gap-2 text-xs text-slate-500"><FiShield className="shrink-0" aria-hidden /> Tidak ada PIN/biometrik palsu disimpan oleh frontend.</p>
    <p className="flex gap-2 text-xs text-slate-500"><FiLock className="shrink-0" aria-hidden /> Penghapusan akun server juga menunggu autentikasi nyata dan konfirmasi server.</p>
  </div>
}

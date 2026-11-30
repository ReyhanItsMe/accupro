/** Reset/hapus DATA LOKAL dengan konfirmasi. Hapus akun server sengaja tidak disamakan dengan hapus data browser. */
import { useState } from 'react'
import { FiAlertTriangle, FiTrash2, FiRefreshCw, FiUserX } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import ConfirmDialog from '../../components/atoms/ConfirmDialog.jsx'
import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import { resetFinancialData, eraseAllLocalData } from '../../services/backupService.js'
import { showToast } from '../../hooks/useToast.js'
import { isRealBackend, callBackend } from '../../services/tauriBridge.js'
import { refreshSecurity, useSecurity } from '../../hooks/useSecurity.js'

export default function DataPage() {
  const { status: securityStatus } = useSecurity()
  const pinRequired = securityStatus?.configured === true
  const [action, setAction] = useState(null)
  const [error, setError] = useState('')
  const [pin, setPin] = useState('')
  async function confirm() {
    try {
      if (pinRequired) await callBackend('unlock_pin', { pin })
      if (action === 'reset') resetFinancialData()
      if (action === 'erase') eraseAllLocalData()
      setError('')
      setAction(null)
      setPin('')
      showToast(action === 'reset' ? 'Data keuangan lokal direset. Muat ulang halaman lain.' : 'Seluruh data aplikasi lokal dihapus. Muat ulang halaman lain.')
    } catch (err) { setAction(null); setPin(''); setError(err.message || 'Penghapusan gagal.'); void refreshSecurity().catch(() => {}) }
  }
  return <div className="space-y-4">
    <SettingsHeader title="Kelola Data" subtitle="Tindakan di bawah hanya berlaku untuk penyimpanan browser lokal." />
    <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800"><FiAlertTriangle className="mt-0.5 shrink-0" aria-hidden /> {isRealBackend() ? 'Reset/hapus di sini hanya mengubah localStorage browser. Jurnal SQLite tidak dihapus dan tidak masuk backup JSON; simpan database secara terpisah.' : 'Buat backup JSON terlebih dahulu. Data demo bawaan aplikasi tetap terlihat setelah reset; tidak ada data server/Drive yang terhapus.'}</p>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiRefreshCw className="text-blue-700" aria-hidden /><h2 className="font-semibold">Reset data keuangan lokal</h2></div>
      <p className="text-sm text-slate-600">Hapus jurnal buatan, catatan Invoice/Tagihan/Piutang/Hutang, kurs cache, dan rancangan saldo awal. Profil usaha & preferensi tampilan tetap ada.</p>
      <Button variant="secondary" onClick={() => setAction('reset')}>Reset data keuangan</Button>
    </section>
    <section className="space-y-3 rounded-2xl border border-red-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiTrash2 className="text-red-600" aria-hidden /><h2 className="font-semibold">Hapus semua data aplikasi lokal</h2></div>
      <p className="text-sm text-slate-600">Hapus semua data buatan & setelan AccuPro dari browser ini. Lisensi dan data SQLite tidak dihapus oleh tombol ini.</p>
      <Button variant="danger" onClick={() => setAction('erase')}>Hapus data lokal</Button>
    </section>
    <section className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center gap-2"><FiUserX className="text-slate-500" aria-hidden /><h2 className="font-semibold">Hapus akun</h2></div>
      <p className="mt-2 text-sm text-slate-600">Tidak ada akun online. Tombol ini tidak menghapus jurnal SQLite atau lisensi perangkat.</p>
      <Button variant="secondary" disabled className="mt-3">Belum tersedia</Button>
    </section>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {action && <ConfirmDialog title={action === 'reset' ? 'Reset data keuangan?' : 'Hapus semua data lokal?'}
      description={action === 'reset' ? 'Jurnal & catatan yang kamu buat akan hilang dari browser ini. Profil dan preferensi tetap ada. Lanjutkan?' : 'Semua data buatan dan setelan lokal akan dihapus permanen dari browser ini. Pastikan sudah menyimpan backup JSON.'}
      confirmLabel={action === 'reset' ? 'Ya, reset' : 'Ya, hapus semua'} danger onClose={() => { setAction(null); setPin('') }} onConfirm={confirm}>{pinRequired && <label className="mt-3 block text-sm font-semibold text-blue-900">Masukkan ulang PIN untuk menghapus data<input type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={e => setPin(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 p-3" /></label>}</ConfirmDialog>}
  </div>
}

/** Reset/hapus DATA LOKAL dengan konfirmasi. Hapus akun server sengaja tidak disamakan dengan hapus data browser. */
import { useState } from 'react'
import { FiAlertTriangle, FiTrash2, FiRefreshCw, FiUserX } from 'react-icons/fi'
import Button from '../../components/atoms/Button.jsx'
import ConfirmDialog from '../../components/atoms/ConfirmDialog.jsx'
import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import { resetFinancialData, eraseAllLocalData } from '../../services/backupService.js'
import { clearLocalNotificationData } from '../../services/localNotifications.js'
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
      if (action === 'erase') {
        eraseAllLocalData()
        await clearLocalNotificationData()
      }
      setError('')
      setAction(null)
      setPin('')
      showToast(action === 'reset' ? 'Catatan tambahan berhasil direset.' : 'Catatan dan pengaturan tambahan berhasil dihapus.')
    } catch (err) { setAction(null); setPin(''); setError(err.message || 'Penghapusan gagal.'); void refreshSecurity().catch(() => {}) }
  }
  return <div className="space-y-4">
    <SettingsHeader dataTour="data-page" title="Kelola Data" subtitle="Kelola catatan tambahan dan pengaturan di perangkat ini." />
    <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800"><FiAlertTriangle className="mt-0.5 shrink-0" aria-hidden /> {isRealBackend() ? 'Tindakan di bawah hanya menghapus catatan tambahan dan pengaturan. Pembukuan utama tidak ikut dihapus. Buat cadangan pembukuan melalui menu Cadangkan & Pulihkan.' : 'Simpan file cadangan data terlebih dahulu. Contoh bawaan aplikasi tetap terlihat setelah reset.'}</p>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiRefreshCw className="text-blue-700" aria-hidden /><h2 className="font-semibold">Reset catatan tambahan</h2></div>
      <p className="text-sm text-slate-600">Hapus jurnal tambahan, catatan lama invoice/tagihan/piutang/utang, kurs tersimpan, dan rancangan saldo awal. Profil usaha dan pilihan tampilan tetap ada.</p>
      <Button variant="secondary" onClick={() => setAction('reset')}>Reset data keuangan</Button>
    </section>
    <section className="space-y-3 rounded-2xl border border-red-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2"><FiTrash2 className="text-red-600" aria-hidden /><h2 className="font-semibold">Hapus catatan & pengaturan tambahan</h2></div>
      <p className="text-sm text-slate-600">Hapus catatan dan pengaturan AccuPro dari perangkat ini. Pembukuan utama dan status aktivasi tidak ikut terhapus.</p>
      <Button variant="danger" onClick={() => setAction('erase')}>Hapus data lokal</Button>
    </section>
    <section className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center gap-2"><FiUserX className="text-slate-500" aria-hidden /><h2 className="font-semibold">Hapus akun</h2></div>
      <p className="mt-2 text-sm text-slate-600">AccuPro tidak memakai akun online. Tombol ini tidak menghapus pembukuan utama atau status aktivasi perangkat.</p>
      <Button variant="secondary" disabled className="mt-3">Belum tersedia</Button>
    </section>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {action && <ConfirmDialog title={action === 'reset' ? 'Reset catatan tambahan?' : 'Hapus catatan & pengaturan tambahan?'}
      description={action === 'reset' ? (isRealBackend() ? 'Jurnal dan catatan tambahan yang kamu buat di perangkat ini akan dihapus. Pembukuan utama tetap ada. Lanjutkan?' : 'Jurnal dan catatan yang kamu buat di pratinjau ini akan dihapus. Contoh bawaan tetap ada. Lanjutkan?') : 'Semua catatan tambahan dan pengaturan AccuPro akan dihapus dari perangkat ini. Pembukuan utama dan status aktivasi tetap ada. Pastikan file cadangan sudah disimpan.'}
      confirmLabel={action === 'reset' ? 'Ya, reset' : 'Ya, hapus semua'} danger onClose={() => { setAction(null); setPin('') }} onConfirm={confirm}>{pinRequired && <label className="mt-3 block text-sm font-semibold text-blue-900">Masukkan ulang PIN untuk menghapus data<input type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={e => setPin(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 p-3" /></label>}</ConfirmDialog>}
  </div>
}

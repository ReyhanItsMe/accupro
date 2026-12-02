/** UI spesifikasi Google Drive; tidak pernah mengirim token demo/backup tanpa OAuth & Rust. */
import { FiCloud, FiLock, FiRefreshCw, FiDownload } from 'react-icons/fi'
import SettingsHeader from '../../components/molecules/SettingsHeader.jsx'
import { useAuth } from '../../hooks/useAuth.js'

export default function CloudPage() {
  const { user } = useAuth()
  return <div className="space-y-4">
    <SettingsHeader title="Cloud Backup" subtitle="Google Drive milik akun yang masuk." />
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-blue-700"><FiCloud className="h-6 w-6" aria-hidden /></span>
      <h2 className="mt-3 font-semibold">Google Drive pribadi</h2>
      <p className="mt-1 text-sm text-slate-600">Identitas lokal: <strong>{user?.name || 'Tamu'}</strong>. Login AccuPro (termasuk Google) tidak memberikan izin Google Drive. Fitur Drive belum diimplementasikan.</p>
      <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Tidak ada file yang diunggah. Fitur ini baru aktif setelah login Google nyata, izin Drive khusus data aplikasi, penyimpanan token aman, dan implementasi Rust.</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      {[{ icon: FiRefreshCw, title: 'Backup ke Drive', caption: 'Unggah JSON/backup terenkripsi ke ruang aplikasi.' }, { icon: FiDownload, title: 'Restore dari akun', caption: 'Rust menelusuri backup dalam Drive akun terhubung.' }].map(({ icon: Icon, title, caption }) => <div key={title} className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 opacity-75"><Icon className="h-5 w-5 text-slate-500" aria-hidden /><h3 className="mt-2 font-semibold">{title}</h3><p className="mt-1 text-xs text-slate-500">{caption}</p><span className="mt-3 inline-block rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600">Belum tersedia</span></div>)}
    </div>
    <p className="flex items-start gap-2 text-xs text-slate-500"><FiLock className="mt-0.5 shrink-0" aria-hidden /> Cadangan cloud tidak memakai password/akun demo. Rencananya file disimpan terpisah per akun di area aplikasi Google Drive; penghapusan akun harus menghapus akses/token sesuai kebijakan privasi.</p>
  </div>
}

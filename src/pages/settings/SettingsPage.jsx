/** Pusat pengaturan AccuPro. Status fitur native selalu ditulis jujur. */
import { Link } from 'react-router'
import { FiBriefcase, FiHardDrive, FiShield, FiCalendar, FiSliders, FiTrash2, FiTag, FiChevronRight, FiInfo, FiBell, FiHelpCircle, FiMessageSquare } from 'react-icons/fi'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import { useLicense } from '../../hooks/useLicense.js'
import LicenseActivation from '../../components/license/LicenseActivation.jsx'
import { useSettings } from '../../hooks/useSettings.js'
import pkg from '../../../package.json'
import useConfirmDialog from '../../hooks/useConfirmDialog.jsx'

const groups = [
  { label: 'Usaha & pembukuan', links: [
    { to: '/settings/business', icon: FiBriefcase, title: 'Profil Usaha & Toko Kasir', caption: 'Identitas bisnis, nama toko, dan informasi struk' },
    { to: '/settings/format', icon: FiSliders, title: 'Format & Mata Uang', caption: 'Simbol Rupiah, desimal, dan pemisah angka' },
    { to: '/settings/fiscal', icon: FiCalendar, title: 'Tahun Buku & Saldo Awal', caption: 'Awal tahun fiskal dan jurnal saldo awal per tahun' },
  ] },
  { label: 'Data & keamanan', links: [
    { to: '/storage', icon: FiHardDrive, title: 'Cadangkan & Pulihkan', caption: 'Simpan dan pindahkan data pembukuan' },
    { to: '/settings/security', icon: FiShield, title: 'Perangkat & lisensi', caption: 'Identitas perangkat dan keamanan offline' },
    { to: '/settings/trash', icon: FiTrash2, title: 'Sampah', caption: 'Pulihkan catatan atau hapus permanen sebelum masa simpan berakhir' },
    { to: '/settings/data', icon: FiTrash2, title: 'Kelola & Hapus Data', caption: 'Reset atau hapus data lokal dengan konfirmasi' },
  ] },
]

export default function SettingsPage() {
  const { status: license, clear } = useLicense()
  const { business } = useSettings()
  const { requestConfirmation, confirmationDialog } = useConfirmDialog()
  return <div className="space-y-6">
    <PageHeader dataTour="settings-page" art eyebrow="Personalisasi" title="Setelan" subtitle="Atur usaha, pembukuan, data, dan keamanan." />
    <div className="rounded-2xl bg-linear-to-br from-blue-700 to-indigo-700 p-5 text-white shadow-lg shadow-blue-900/10">
      <p className="text-xs font-medium text-blue-100">Lisensi aktif · {license?.status || 'Belum diperiksa'}</p>
      <p className="mt-1 truncate text-lg font-bold">{business.name || 'Usaha Saya'}</p>
      <p className="truncate text-sm text-blue-100">ID perangkat: {license?.device_id || '-'} · {license?.days_remaining ?? '-'} hari tersisa</p>
    </div>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-blue-900/5"><h2 className="text-lg font-bold text-slate-900">Perpanjang lisensi</h2><p className="mt-1 mb-5 text-sm text-slate-500">Kedaluwarsa: {license?.expires_at ? new Date(license.expires_at * 1000).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'} WIB. Perpanjangan bisa dilakukan sebelum jatuh tempo.</p><Link to="/pricelist" className="mb-5 flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm font-semibold text-blue-700 hover:bg-blue-100"><FiTag aria-hidden /> Lihat harga & pilihan paket <FiChevronRight className="ml-auto" aria-hidden /></Link><LicenseActivation renewal /><button type="button" className="mt-6 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-red-600" onClick={async () => { const confirmed = await requestConfirmation({ title: 'Hapus aktivasi perangkat?', description: 'Aktivasi AccuPro akan dihapus dari perangkat ini. Data keuangan tetap disimpan.', confirmLabel: 'Hapus aktivasi', danger: true }); if (confirmed) void clear().catch(() => {}) }}>Hapus aktivasi perangkat</button></section>
    {confirmationDialog}
    {groups.map(group => <section key={group.label}>
      <h2 className="mb-2 px-1 text-xs font-bold tracking-wider text-slate-500 uppercase">{group.label}</h2>
      <div className="space-y-2">{group.links.map(({to,icon:Icon,title,caption,pending}) => <Link key={to} to={to} className="group flex min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700"><Icon className="h-5 w-5" aria-hidden /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{title}</span><span className="block truncate text-xs text-slate-500">{caption}</span></span>
        {pending && <span className="shrink-0 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700">{to === '/settings/security' ? 'Perlu setup' : 'Native nanti'}</span>}
        <FiChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>)}</div>
    </section>)}
    <div className="grid grid-cols-2 gap-2"><Link to="/help" className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs font-semibold text-blue-800 hover:bg-blue-100"><FiHelpCircle aria-hidden /> Bantuan & FAQ</Link><Link to="/help/bug" className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs font-semibold text-blue-800 hover:bg-blue-100"><FiMessageSquare aria-hidden /> Lapor Bug</Link></div>
    <div className="flex flex-wrap gap-3 px-1 text-xs"><Link className="text-blue-700 hover:underline" to="/notifications"><FiBell className="inline" aria-hidden /> Notifikasi</Link><Link className="text-blue-700 hover:underline" to="/export">Unduh Data</Link></div>
    <p className="flex items-center gap-2 px-1 text-xs text-slate-500"><FiInfo aria-hidden /> AccuPro v{pkg.version} · Aktivasi diperiksa di perangkat, tanpa perlu koneksi internet</p>
  </div>
}

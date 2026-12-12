/** Pusat pengaturan AccuPro. Status fitur native selalu ditulis jujur. */
import { Link } from 'react-router'
import { FiInfo, FiBell, FiHelpCircle, FiMessageSquare } from 'react-icons/fi'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import { useSettings } from '../../hooks/useSettings.js'
import pkg from '../../../package.json'
import { SETTINGS_GROUPS } from '../../config/settingsNav.js'
import LinkList from '../../components/molecules/LinkList.jsx'


export default function SettingsPage() {
  const { business } = useSettings()
  return <div className="space-y-6">
    <PageHeader dataTour="settings-page" art eyebrow="Personalisasi" title="Setelan" subtitle="Atur usaha, pembukuan, data, dan keamanan." />
    <div className="rounded-2xl bg-linear-to-br from-blue-700 to-indigo-700 p-5 text-white shadow-lg shadow-blue-900/10">
      <p className="text-xs font-medium text-blue-100">AccuPro gratis · semua fitur terbuka</p>
      <p className="mt-1 truncate text-lg font-bold">{business.name || 'Usaha Saya'}</p>
    </div>
    <LinkList groups={SETTINGS_GROUPS} pendingLabel={({ to }) => (to === '/settings/security' ? 'Perlu setup' : 'Native nanti')} />
    <div className="grid grid-cols-2 gap-2"><Link to="/help" className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs font-semibold text-blue-800 hover:bg-blue-100"><FiHelpCircle aria-hidden /> Bantuan & FAQ</Link><Link to="/help/bug" className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs font-semibold text-blue-800 hover:bg-blue-100"><FiMessageSquare aria-hidden /> Lapor Bug</Link></div>
    <div className="flex flex-wrap gap-3 px-1 text-xs"><Link className="text-blue-700 hover:underline" to="/notifications"><FiBell className="inline" aria-hidden /> Notifikasi</Link><Link className="text-blue-700 hover:underline" to="/export">Unduh Data</Link></div>
    <p className="flex items-center gap-2 px-1 text-xs text-slate-500"><FiInfo aria-hidden /> AccuPro v{pkg.version} · Gratis, tanpa langganan, berjalan offline di perangkat</p>
  </div>
}

import { NavLink } from 'react-router'
import { SETTINGS_GROUPS } from '../../config/settingsNav.js'

/**
 * Bingkai halaman Setelan. Di layar lebar (xl ke atas) menu ditampilkan di kiri
 * dan tetap terlihat saat menjelajah. Di layar kecil hanya isi halaman yang tampil.
 */
export default function SettingsFrame({ children }) {
  return <div className="xl:grid xl:grid-cols-[13.5rem_minmax(0,1fr)] xl:items-start xl:gap-6">
    <nav aria-label="Menu setelan" className="hidden xl:sticky xl:top-24 xl:block">
      {SETTINGS_GROUPS.map(group => <div key={group.label} className="mb-4">
        <p className="mb-1.5 px-2.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase">{group.label}</p>
        <ul className="space-y-0.5">
          {group.links.map(({ to, icon: Icon, title }) => <li key={to}>
            <NavLink to={to} end className={({ isActive }) => `flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm transition-colors ${isActive ? 'bg-blue-600 font-semibold text-white' : 'text-slate-700 hover:bg-slate-100'}`}>
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span className="truncate">{title}</span>
            </NavLink>
          </li>)}
        </ul>
      </div>)}
    </nav>
    <div className="min-w-0">{children}</div>
  </div>
}

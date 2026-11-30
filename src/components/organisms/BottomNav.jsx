/** Navigasi bawah mobile dengan ikon dari react-icons. Item menyesuaikan rute di App.jsx. */
import { NavLink } from 'react-router'
import { FiHome, FiBookOpen, FiBarChart2, FiDatabase } from 'react-icons/fi'

const items = [
  { to: '/', label: 'Beranda', icon: FiHome, end: true },
  { to: '/journal', label: 'Jurnal', icon: FiBookOpen },
  { to: '/reports', label: 'Laporan', icon: FiBarChart2 },
  { to: '/storage', label: 'Data', icon: FiDatabase },
]

export default function BottomNav() {
  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto grid w-full max-w-3xl grid-cols-4">
        {items.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <Icon className="h-5 w-5" aria-hidden />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

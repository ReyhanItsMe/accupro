/**
 * Floating bar di bawah layar - portrait: memanjang penuh selebar layar
 * (landscape: diseimbangkan di tengah dengan lebar maksimal, rapian menyusul).
 *
 *   [ (4 ikon navigasi - item aktif "tumbuh" & menampilkan label) ]  (+)  ← tombol utama, terpisah di kanan
 *
 * Tombol ☰ untuk sidebar ada di TopHeader.
 */
import { Link, NavLink, useLocation } from 'react-router'
import { FiPlus } from 'react-icons/fi'
import { NAV_ITEMS, PRIMARY_ACTION } from '../../config/navItems.js'

function isActivePath(pathname, { to, end }) {
  return end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`)
}

export default function FloatingBar({ docked = false }) {
  const { pathname } = useLocation()

  return (
    <div
      className={`pointer-events-none fixed bottom-0 z-30 flex justify-center px-3 pb-[calc(0.75rem+var(--app-safe-bottom))] ${
        docked ? 'left-72 right-0' : 'inset-x-0'
      }`}
    >
      <div data-tour="primary-navigation" className="pointer-events-auto flex w-full max-w-3xl items-center gap-3 md:max-w-4xl xl:max-w-6xl">
        {/* Navigasi utama */}
        <nav
          aria-label="Navigasi utama"
          className="flex flex-1 items-center gap-1 rounded-full border border-slate-200/70 bg-white/80 p-1.5 shadow-xl shadow-slate-900/10 backdrop-blur-xl"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = isActivePath(pathname, item)
            const Icon = item.icon

            return (
              <div
                key={item.to}
                className="relative flex min-w-0 transition-[flex-grow] duration-300 ease-out"
                style={{ flexGrow: isActive ? 1.7 : 1, flexBasis: 0 }}
              >
                <NavLink
                  to={item.to}
                  end={item.end}
                  aria-label={item.label}
                  className={`flex h-11 w-full min-w-0 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-semibold transition-[background-color,color,scale] duration-200 active:scale-95 ${
                    isActive
                      ? 'bg-slate-900 text-white shadow-md'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden />
                  {isActive && <span className="truncate animate-fade-in">{item.label}</span>}
                </NavLink>
              </div>
            )
          })}
        </nav>

        {/* Tombol utama (+) - terpisah dari bar */}
        <Link
          to={PRIMARY_ACTION.to}
          aria-label={PRIMARY_ACTION.label}
          className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 transition-[background-color,scale] duration-200 hover:scale-105 hover:bg-indigo-700 active:scale-95"
        >
          <FiPlus className="h-6 w-6" aria-hidden />
        </Link>
      </div>
    </div>
  )
}

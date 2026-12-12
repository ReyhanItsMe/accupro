/**
 * Header atas: logo AccuPro (versi horizontal) di kiri;
 * di kanan: ikon lonceng notifikasi + tombol ☰ untuk membuka sidebar.
 */
import { useEffect, useState } from 'react'
import { FiBell, FiMenu, FiX } from 'react-icons/fi'
import { Link } from 'react-router'
import logoHorizontal from '../../assets/logo/accupro-logo-horizontal.webp'

const iconButton =
  'grid h-10 w-10 cursor-pointer place-items-center rounded-full text-slate-700 transition-[background-color,color,scale] duration-200 hover:bg-slate-100 hover:text-slate-900 active:scale-95'

const clockFormat = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false })

/** Jam 24 jam (contoh 19.47). Diperbarui setiap 30 detik. */
function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export default function TopHeader({ isSidebarOpen, onToggleSidebar, docked = false }) {
  const now = useClock()
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/90 pt-[var(--app-safe-top)] backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between gap-3 px-4 md:max-w-4xl xl:max-w-6xl">
        <img
          src={logoHorizontal}
          alt="AccuPro"
          width={640}
          height={141}
          draggable={false}
          className="h-9 w-auto select-none"
        />

        <div className="flex items-center gap-1">
          <time dateTime={now.toISOString()} aria-label={`Pukul ${clockFormat.format(now)}`} className="mr-1 text-sm font-semibold tabular-nums text-slate-700">
            {clockFormat.format(now)}
          </time>
          <Link
            data-tour="notifications-bell"
            to="/notifications"
            aria-label="Notifikasi"
            className={`group ${iconButton}`}
          >
            {/* Micro-animation: lonceng bergetar saat hover */}
            <FiBell className="h-5 w-5 group-hover:animate-ring" aria-hidden />
          </Link>

          {/* Tombol sidebar - ikon berubah ☰ → ✕ (micro-animation). Tidak dipakai saat sidebar tetap. */}
          {!docked && <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={isSidebarOpen ? 'Tutup menu' : 'Buka menu'}
            aria-controls="app-sidebar"
            aria-expanded={isSidebarOpen}
            className={`relative ${iconButton}`}
          >
            <FiMenu
              className={`absolute h-5 w-5 transition-[opacity,rotate] duration-300 ${
                isSidebarOpen ? 'rotate-90 opacity-0' : 'rotate-0 opacity-100'
              }`}
              aria-hidden
            />
            <FiX
              className={`absolute h-5 w-5 transition-[opacity,rotate] duration-300 ${
                isSidebarOpen ? 'rotate-0 opacity-100' : '-rotate-90 opacity-0'
              }`}
              aria-hidden
            />
          </button>}
        </div>
      </div>
    </header>
  )
}

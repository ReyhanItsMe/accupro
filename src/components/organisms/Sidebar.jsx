/**
 * Sidebar yang muncul dari kiri (dikontrol tombol ☰ di TopHeader).
 * Susunan: header (logo + tutup) → banner → navigasi per label seksi (tanpa sub-kategori)
 *          → opsi akun + tombol setelan → keluar.
 * Nama item panjang dipotong satu baris dengan elipsis (…). Item muncul berurutan (stagger) saat dibuka.
 */
import { useEffect } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { FiX, FiLogOut, FiSettings } from 'react-icons/fi'
import { PRIMARY_ACTION as PRIMARY, SIDEBAR_SECTIONS } from '../../config/navItems.js'
import { useNetworkStatus } from '../../hooks/useNetworkStatus.js'
import { useAuth } from '../../hooks/useAuth.js'
import { showToast } from '../../hooks/useToast.js'
import logoStacked from '../../assets/logo/accupro-logo-stacked.png'
import banner from '../../assets/banner/sidebar-banner.png'

const STAGGER_MS = 30
const METHOD_LABEL = { google: 'Google', email: 'Email', otp: 'OTP No. HP' }

function staggerStyle(open, index) {
  return { transitionDelay: open ? `${80 + index * STAGGER_MS}ms` : '0ms' }
}

const itemMotion = (open) =>
  `transition-[opacity,translate] duration-300 ease-out ${
    open ? 'translate-x-0 opacity-100' : '-translate-x-3 opacity-0'
  }`

/** Satu baris: ikon + label (elipsis) + tag "Segera" bila belum ada halaman. */
const rowClass = (active) =>
  `flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
    active ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-100'
  }`

function RowContent({ icon: Icon, label, comingSoon }) {
  return (
    <>
      <Icon className="h-5 w-5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {comingSoon && <span className="shrink-0 text-[10px] font-medium text-slate-400">Segera</span>}
    </>
  )
}

export default function Sidebar({ open, onClose }) {
  const { isOnline } = useNetworkStatus()
  const { user, signOut } = useAuth()
  const { pathname } = useLocation()

  // Tutup dengan tombol Escape saat sidebar terbuka.
  useEffect(() => {
    if (!open) return undefined
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  function handleSignOut() {
    signOut()
    onClose()
  }

  function handleComingSoon(label) {
    onClose()
    showToast(`${label} segera hadir`)
  }

  const displayName = user?.name ?? 'Tamu'
  const initial = displayName.charAt(0).toUpperCase()
  const methodLabel = METHOD_LABEL[user?.method] ?? ''

  // Nomor urut global untuk stagger antar seksi
  let rowIndex = 0

  return (
    <>
      {/* Latar gelap — klik untuk menutup */}
      <div
        aria-hidden
        onClick={onClose}
        className={`fixed inset-0 z-30 bg-slate-900/40 transition-opacity duration-300 ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      <aside
        id="app-sidebar"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        aria-hidden={!open}
        inert={!open}
        className={`fixed inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] flex-col bg-white pt-[var(--app-safe-top)] pb-[var(--app-safe-bottom)] shadow-2xl transition-[translate] duration-300 ease-out ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Header sidebar */}
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <img src={logoStacked} alt="AccuPro" width={400} height={287} className="h-10 w-auto" draggable={false} />
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu"
            className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full text-slate-500 transition-[background-color,color,scale] duration-200 hover:bg-slate-100 hover:text-slate-900 active:scale-95"
          >
            <FiX className="h-5 w-5" aria-hidden />
          </button>
        </div>

        {/* Banner */}
        <div className={itemMotion(open)} style={staggerStyle(open, 0)}>
          <img
            src={banner}
            alt="AccuPro — Accounting Professional"
            width={768}
            height={432}
            draggable={false}
            className="aspect-[16/9] w-full select-none object-cover"
          />
        </div>

        {/* Navigasi per label seksi */}
        <nav aria-label="Menu samping" className="flex-1 overflow-y-auto px-3 pt-2 pb-3">
          {SIDEBAR_SECTIONS.map((section) => (
            <section key={section.id} aria-label={section.label} className="mt-3 first:mt-1">
              <p className="mb-1 px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                {section.label}
              </p>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const index = rowIndex++
                  const active = item.to ? pathname === item.to : false
                  return (
                    <li key={item.id} className={itemMotion(open)} style={staggerStyle(open, index + 1)}>
                      {item.to ? (
                        <NavLink to={item.to} end={item.to === '/'} onClick={onClose} aria-label={item.label} className={rowClass(active)}>
                          <RowContent icon={item.icon} label={item.label} />
                        </NavLink>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleComingSoon(item.label)}
                          aria-label={item.label}
                          className={rowClass(false)}
                        >
                          <RowContent icon={item.icon} label={item.label} comingSoon />
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}

          <div className={`mt-4 ${itemMotion(open)}`} style={staggerStyle(open, rowIndex + 1)}>
            <Link
              to={PRIMARY.to}
              onClick={onClose}
              className="flex items-center gap-3 rounded-xl bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 active:bg-blue-800"
            >
              <PRIMARY.icon className="h-5 w-5" aria-hidden />
              <span className="truncate">{PRIMARY.label}</span>
            </Link>
          </div>
        </nav>

        {/* Opsi akun + tombol setelan */}
        <div className="space-y-2 border-t border-slate-100 p-3">
          <div className={itemMotion(open)} style={staggerStyle(open, rowIndex + 2)}>
            <div className="flex items-center gap-1 rounded-xl bg-slate-50 p-1.5">
              <Link
                to="/settings"
                onClick={onClose}
                aria-label={`Akun: ${displayName}`}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1.5 py-1 transition-colors hover:bg-slate-200/60"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-blue-600 text-sm font-bold text-white">
                  {initial}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-900">{displayName}</span>
                  <span className="flex items-center gap-1.5 text-xs text-slate-500">
                    <span
                      aria-hidden
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`}
                    />
                    <span className="truncate">
                      {isOnline ? 'Online' : 'Offline'}
                      {methodLabel ? ` · ${methodLabel}` : ''}
                    </span>
                  </span>
                </span>
              </Link>
              <Link
                to="/settings"
                onClick={onClose}
                aria-label="Setelan"
                className="group grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-500 transition-[background-color,color,scale] duration-200 hover:bg-slate-200/60 hover:text-slate-900 active:scale-95"
              >
                {/* Micro-animation: roda gigi berputar saat hover */}
                <FiSettings
                  className="h-5 w-5 transition-transform duration-300 group-hover:rotate-90"
                  aria-hidden
                />
              </Link>
            </div>
          </div>

          {/* TODO: ganti dengan authService.signOut() */}
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 active:bg-red-100"
          >
            <FiLogOut className="h-4 w-4" aria-hidden />
            Keluar
          </button>
        </div>
      </aside>
    </>
  )
}

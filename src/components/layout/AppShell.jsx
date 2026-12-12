import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { isNative } from '../../services/capacitorBridge.js'
import { dispatchBackAction } from '../../context/backActionStack.js'
import TopHeader from '../organisms/TopHeader.jsx'
import FloatingBar from '../organisms/FloatingBar.jsx'
import Sidebar from '../organisms/Sidebar.jsx'
import Toast from '../molecules/Toast.jsx'
import Skeleton from '../atoms/Skeleton.jsx'
import { useMediaQuery, DOCKED_SIDEBAR_QUERY } from '../../hooks/useMediaQuery.js'
import OnboardingTourProvider from '../onboarding/OnboardingTourProvider.jsx'
import UpdateGate from '../organisms/UpdateGate.jsx'
import { useIdleLock } from '../../hooks/useIdleLock.js'
import { runAutoBackupIfDue } from '../../services/autoBackup.js'

/**
 * Kerangka halaman utama: TopHeader (logo · 🔔 · ☰) + konten (<Outlet />) + FloatingBar + Sidebar.
 * - Status buka/tutup sidebar dipegang di sini (satu sumber untuk TopHeader & Sidebar).
 * - Konten dibungkus `key={pathname}` supaya tiap pindah halaman memutar animasi fade-up.
 */
export default function AppShell() {
  // Cadangan otomatis diperiksa sekali setiap aplikasi dibuka, setelah gerbang keamanan lolos.
  useEffect(() => { void runAutoBackupIfDue().catch(() => {}) }, [])
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  // Di layar lebar (>= 1024 px) sidebar tetap terlihat di kiri dan tidak lagi berupa drawer.
  const docked = useMediaQuery(DOCKED_SIDEBAR_QUERY)
  const { pathname, hash } = useLocation()
  const navigate = useNavigate()
  const routeRef = useRef({ pathname, navigate })
  const toggleSidebar = useCallback(() => setIsSidebarOpen((open) => !open), [])
  useIdleLock()
  const closeSidebar = useCallback(() => setIsSidebarOpen(false), [])

  useEffect(() => { routeRef.current = { pathname, navigate } }, [navigate, pathname])

  // Pindah halaman mulai dari atas. Jika ada #hash (mis. dari Pusat Bantuan), langsung ke bagian itu.
  useLayoutEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
      return undefined
    }
    const frame = requestAnimationFrame(() => {
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [pathname, hash])

  const handleBack = useCallback(() => {
    if (dispatchBackAction()) return true
    const { pathname: currentPath, navigate: go } = routeRef.current
    const historyIndex = window.history.state?.idx
    if (Number.isInteger(historyIndex) && historyIndex > 0) {
      go(-1)
      return true
    }
    if (currentPath !== '/') {
      go('/', { replace: true })
      return true
    }
    // At the home route, consume Android Back rather than unexpectedly exiting.
    return true
  }, [])

  useEffect(() => {
    if (!isNative()) return undefined
    let cancelled = false
    let listener
    void import('@capacitor/app').then(({ App }) => App.addListener('backButton', () => { handleBack() }))
      .then(registered => {
        if (cancelled) void registered.remove()
        else listener = registered
      })
      .catch(() => {})
    return () => {
      cancelled = true
      if (listener) void listener.remove()
    }
  }, [handleBack])

  useEffect(() => {
    const handleEscape = event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (handleBack()) event.preventDefault()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [handleBack])

  return (
    <OnboardingTourProvider>
      <div className={`relative flex min-h-dvh flex-col overflow-clip bg-[#f8faff] text-slate-900 ${docked ? 'pl-72' : ''}`}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-24 h-[32rem] bg-[radial-gradient(ellipse_at_12%_12%,rgba(191,219,254,.32),transparent_53%),radial-gradient(ellipse_at_92%_60%,rgba(199,210,254,.25),transparent_48%)]" />
        <TopHeader isSidebarOpen={isSidebarOpen} onToggleSidebar={toggleSidebar} docked={docked} />
        <main className="relative mx-auto w-full max-w-3xl flex-1 px-4 pt-5 pb-[calc(8rem+var(--app-safe-bottom))] md:max-w-4xl xl:max-w-6xl">
          <MotionConfig reducedMotion="user">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={pathname}
              className="reveal-deep"
              initial={false}
              exit={{ opacity: 0, y: -4, pointerEvents: 'none' }}
              transition={{ duration: 0.14, ease: 'easeOut' }}
            >
              <Suspense fallback={<div aria-busy="true" className="space-y-4"><Skeleton className="h-8 w-48" /><Skeleton className="h-32 w-full rounded-2xl" /><Skeleton className="h-44 w-full rounded-2xl" /></div>}><Outlet /></Suspense>
            </motion.div>
          </AnimatePresence>
          </MotionConfig>
        </main>
        <FloatingBar docked={docked} />
        <Sidebar open={isSidebarOpen} onClose={closeSidebar} docked={docked} />
        {/* Toast global (showToast dari hooks/useToast.js) */}
        <Toast />
        <UpdateGate />
      </div>
    </OnboardingTourProvider>
  )
}

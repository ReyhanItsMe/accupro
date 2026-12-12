import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { LandingPage, PrivacyPage, TermsPage } from './LandingPages.jsx'
import { SITE_NAME } from './siteContent.js'

const TITLES = {
  '/': `${SITE_NAME}: Pembukuan offline untuk usaha`,
  '/privacy': `Kebijakan Privasi | ${SITE_NAME}`,
  '/terms': `Ketentuan Layanan | ${SITE_NAME}`,
}

/** Mode build landing (Vercel): hanya situs publik. Rute aplikasi dialihkan ke beranda. */
export default function LandingApp() {
  const { pathname } = useLocation()
  useEffect(() => {
    document.title = TITLES[pathname.replace(/\/$/, '') || '/'] ?? SITE_NAME
  }, [pathname])
  return (
    <Routes>
      <Route index element={<LandingPage />} />
      <Route path="privacy" element={<PrivacyPage />} />
      <Route path="terms" element={<TermsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

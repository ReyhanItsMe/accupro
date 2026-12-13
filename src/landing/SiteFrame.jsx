import { Link, NavLink } from 'react-router'
import { FiGithub } from 'react-icons/fi'
import { ISSUES_URL, LAST_UPDATED, LATEST_RELEASE_URL, REPO_URL, SITE_NAME, SITE_OWNER } from './siteContent.js'

const navClass = ({ isActive }) => `text-sm font-medium transition-colors ${isActive ? 'text-blue-700' : 'text-slate-600 hover:text-blue-700'}`

/** Kerangka situs publik: header, konten, dan footer. Tidak memakai komponen aplikasi. */
export default function SiteFrame({ children }) {
  return (
    <div className="flex min-h-dvh flex-col bg-white text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-3">
          <Link to="/" className="flex items-center gap-2 font-extrabold tracking-tight text-slate-900">
            <img src="/favicon.png" alt="" className="h-7 w-7 rounded-md" />
            {SITE_NAME}
          </Link>
          <nav aria-label="Navigasi utama" className="flex items-center gap-3 sm:gap-5">
            <NavLink to="/privacy" className={props => `${navClass(props)} hidden sm:inline`}>Privasi</NavLink>
            <NavLink to="/terms" className={props => `${navClass(props)} hidden sm:inline`}>Ketentuan</NavLink>
            <a href={LATEST_RELEASE_URL} target="_blank" rel="noreferrer" className="whitespace-nowrap rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-blue-700">Unduh APK</a>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="text-slate-600 hover:text-blue-700" aria-label="Repositori GitHub AccuPro">
              <FiGithub aria-hidden />
            </a>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-5 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 {SITE_OWNER}. Dirilis dengan lisensi MIT. Diperbarui {LAST_UPDATED}.</p>
          <div className="flex flex-wrap gap-4">
            <Link to="/privacy" className="hover:text-blue-700">Kebijakan Privasi</Link>
            <Link to="/terms" className="hover:text-blue-700">Ketentuan Layanan</Link>
            <a href={ISSUES_URL} target="_blank" rel="noreferrer" className="hover:text-blue-700">Hubungi kami</a>
          </div>
        </div>
      </footer>
    </div>
  )
}

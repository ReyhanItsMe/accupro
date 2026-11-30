import { NavLink, Outlet } from 'react-router'

/** Kerangka halaman: header + navigasi, area konten (<Outlet />), dan footer. */
export default function RootLayout() {
  const year = new Date().getFullYear()

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="container app-header__inner">
          <NavLink to="/" className="brand" aria-label="AccuPro — ke beranda">
            <span className="brand__mark" aria-hidden="true">
              A
            </span>
            <span className="brand__name">AccuPro</span>
          </NavLink>

          <nav className="app-nav" aria-label="Navigasi utama">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `app-nav__link${isActive ? ' is-active' : ''}`
              }
            >
              Beranda
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="app-main">
        <div className="container">
          <Outlet />
        </div>
      </main>

      <footer className="app-footer">
        <div className="container">
          <p>
            © {year} AccuPro · Dibangun dengan Vite, React &amp; React Router
          </p>
        </div>
      </footer>
    </div>
  )
}

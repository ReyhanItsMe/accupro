import pkg from '../../package.json'

/** Daftar stack yang terpasang, dibaca langsung dari package.json agar selalu akurat. */
const stack = [
  { name: 'Vite', role: 'Build tool & dev server', version: pkg.devDependencies?.vite },
  { name: 'React', role: 'UI library', version: pkg.dependencies?.react },
  { name: 'React DOM', role: 'Renderer browser', version: pkg.dependencies?.['react-dom'] },
  { name: 'React Router', role: 'Routing (v8)', version: pkg.dependencies?.['react-router'] },
  { name: 'ESLint', role: 'Linting', version: pkg.devDependencies?.eslint },
]

const nextSteps = [
  'Jelaskan fitur & halaman yang dibutuhkan AccuPro.',
  'Tambahkan halaman baru di src/pages dan daftarkan rutenya di src/App.jsx.',
  'Pecah UI yang dipakai berulang ke src/components.',
  'Hubungkan ke API / backend bila sudah ada.',
]

export default function HomePage() {
  return (
    <section className="hero">
      <span className="hero__badge">Versi {pkg.version} · Starter</span>
      <h1 className="hero__title">
        Selamat datang di <span className="hero__highlight">AccuPro</span>
      </h1>
      <p className="hero__subtitle">
        Project sudah terinisialisasi dan siap dikembangkan. Berikut ringkasan
        teknologi yang terpasang dan langkah selanjutnya.
      </p>

      <div className="grid">
        <article className="card">
          <h2 className="card__title">Teknologi terpasang</h2>
          <ul className="stack-list">
            {stack.map((item) => (
              <li key={item.name} className="stack-list__item">
                <div>
                  <strong>{item.name}</strong>
                  <small>{item.role}</small>
                </div>
                <code>{item.version ?? '-'}</code>
              </li>
            ))}
          </ul>
        </article>

        <article className="card">
          <h2 className="card__title">Langkah selanjutnya</h2>
          <ol className="steps">
            {nextSteps.map((step, index) => (
              <li key={step} className="steps__item">
                <span className="steps__number">{index + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </article>
      </div>

      <article className="card card--code">
        <h2 className="card__title">Struktur proyek</h2>
        <pre>
          <code>{`src/
├── main.jsx            # Entry point + <BrowserRouter>
├── App.jsx             # Definisi rute
├── index.css           # Style global
├── layouts/
│   └── RootLayout.jsx  # Header, <Outlet />, footer
└── pages/
    ├── HomePage.jsx
    └── NotFoundPage.jsx`}</code>
        </pre>
      </article>
    </section>
  )
}

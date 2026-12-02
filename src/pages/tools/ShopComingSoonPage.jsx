import { FiArrowRight, FiClock, FiShoppingBag } from 'react-icons/fi'
import { Link } from 'react-router'
import PageHeader from '../../components/molecules/PageHeader.jsx'

export default function ShopComingSoonPage() {
  return <div className="space-y-5">
    <PageHeader art eyebrow="Mode toko" title="Toko / Kasir" subtitle="Fitur kasir AccuPro sedang disiapkan." />
    <section aria-labelledby="cashier-coming-soon-title" className="relative isolate overflow-hidden rounded-[2rem] border border-blue-100 bg-linear-to-br from-white via-blue-50 to-indigo-100 p-6 shadow-sm sm:p-10">
      <div aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full bg-blue-200/50 blur-3xl" />
      <div className="relative grid gap-7 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white/85 px-3 py-1.5 text-[11px] font-bold tracking-[.12em] text-blue-800">
            <FiClock aria-hidden /> COMING SOON
          </span>
          <h2 id="cashier-coming-soon-title" className="mt-5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Kasir AccuPro segera hadir</h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600">Modul kasir sedang disiapkan dan belum tersedia untuk mencatat penjualan, memproses pembayaran, atau mencetak struk.</p>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600">Untuk pencatatan pembukuan yang tersedia saat ini, gunakan halaman Jurnal.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to="/journal/new" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 active:scale-[.98]">Buka Jurnal <FiArrowRight aria-hidden /></Link>
            <Link to="/settings/business" className="inline-flex min-h-11 items-center rounded-xl border border-blue-200 bg-white/80 px-4 py-2.5 text-sm font-semibold text-blue-800 transition hover:bg-white">Profil Usaha</Link>
          </div>
        </div>
        <div aria-hidden="true" className="hidden h-32 w-32 place-items-center rounded-[2rem] border border-white/80 bg-white/75 text-blue-700 shadow-sm sm:grid">
          <FiShoppingBag className="h-14 w-14" />
        </div>
      </div>
    </section>
  </div>
}

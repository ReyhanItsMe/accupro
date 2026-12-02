import { FiShoppingBag, FiArrowLeft } from 'react-icons/fi'
import { Link } from 'react-router'
import PageHeader from '../../components/molecules/PageHeader.jsx'

export default function ShopPlaceholderPage() {
  return <div className="space-y-6">
    <PageHeader art eyebrow="Mode toko aktif" title="Toko / Kasir" subtitle="Ruang untuk modul kasir mendatang." />
    <section className="relative isolate overflow-hidden rounded-[2rem] border border-blue-100 bg-linear-to-br from-white via-blue-50 to-indigo-100 p-8 shadow-sm transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-lg sm:p-12">
      <div aria-hidden className="pointer-events-none absolute -top-20 -right-10 h-56 w-56 rounded-full bg-blue-200/50 blur-3xl" />
      <div className="relative grid h-16 w-16 place-items-center rounded-2xl bg-white text-blue-700 shadow-sm"><FiShoppingBag className="h-8 w-8" aria-hidden /></div>
      <h2 className="relative mt-6 text-2xl font-bold text-slate-900">Kasir sedang disiapkan</h2>
      <p className="relative mt-2 max-w-lg text-sm leading-relaxed text-slate-600">Halaman ini sengaja hanya placeholder. Belum ada transaksi, stok, pembayaran, atau cetak struk; jangan gunakan sebagai sistem kasir produksi.</p>
      <Link to="/settings/business" className="relative mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 shadow-sm transition-transform hover:-translate-y-0.5 active:scale-95"><FiArrowLeft aria-hidden /> Kembali ke setelan toko</Link>
    </section>
  </div>
}

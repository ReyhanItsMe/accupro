import PageHeader from '../../components/molecules/PageHeader.jsx'
import CashierTab from './CashierTab.jsx'
import CustomersTab from './CustomersTab.jsx'
import ProductsTab from './ProductsTab.jsx'
import ReportTab from './ReportTab.jsx'
import SalesTab from './SalesTab.jsx'
import SettingsTab from './SettingsTab.jsx'
import ShiftTab from './ShiftTab.jsx'
import bannerKasir from '../../assets/banner/shop/kasir.webp'
import bannerProduk from '../../assets/banner/shop/produk.webp'
import bannerRiwayat from '../../assets/banner/shop/riwayat.webp'
import bannerShift from '../../assets/banner/shop/shift.webp'
import bannerPelanggan from '../../assets/banner/shop/pelanggan.webp'
import bannerLaporan from '../../assets/banner/shop/laporan.webp'
import bannerPengaturan from '../../assets/banner/shop/pengaturan.webp'

/** Satu halaman per menu Toko di sidebar. Setiap halaman memuat datanya sendiri saat dibuka, bukan per scan. */
const SECTIONS = {
  kasir: {
    title: 'Kasir', subtitle: 'Jual, cetak struk, dan kelola stok tanpa koneksi internet.', banner: bannerKasir, Body: CashierTab,
  },
  produk: {
    title: 'Produk & stok', subtitle: 'Produk, barcode, kategori, harga grosir, promo, dan stok.', banner: bannerProduk, Body: ProductsTab,
  },
  riwayat: {
    title: 'Riwayat transaksi', subtitle: 'Lihat transaksi, batalkan, atau retur barang.', banner: bannerRiwayat, Body: SalesTab,
  },
  shift: {
    title: 'Shift & kas', subtitle: 'Buka dan tutup shift, catat kas masuk dan keluar.', banner: bannerShift, Body: ShiftTab,
  },
  pelanggan: {
    title: 'Pelanggan & piutang', subtitle: 'Data pelanggan dan pembayaran piutang kredit.', banner: bannerPelanggan, Body: CustomersTab,
  },
  laporan: {
    title: 'Laporan kasir', subtitle: 'Penjualan, pembayaran, PPN, HPP, dan laba kotor per periode.', banner: bannerLaporan, Body: ReportTab,
  },
  pengaturan: {
    title: 'Pengaturan toko', subtitle: 'Shift wajib, lebar struk, PIN diskon, dan aturan PPN.', banner: bannerPengaturan, Body: SettingsTab,
  },
}

export default function ShopPage({ section = 'kasir' }) {
  const page = SECTIONS[section] ?? SECTIONS.kasir
  const { Body } = page
  return <div className="space-y-5">
    <PageHeader art banner={page.banner} eyebrow="Toko" title={page.title} subtitle={page.subtitle} />
    <Body />
  </div>
}

/**
 * Definisi item navigasi - satu sumber untuk FloatingBar & Sidebar.
 */
import {
  FiHome,
  FiBookOpen,
  FiBook,
  FiFilePlus,
  FiLayers,
  FiBarChart2,
  FiPieChart,
  FiTrendingUp,
  FiActivity,
  FiCalendar,
  FiDatabase,
  FiPercent,
  FiDollarSign,
  FiTag,
  FiPlus,
  FiHelpCircle,
  FiMessageSquare,
  FiShoppingCart,
  FiPackage,
  FiClock,
  FiUserCheck,
  FiUsers,
  FiSettings,
  FiRepeat,
} from 'react-icons/fi'
import { MdCalculate } from 'react-icons/md'

/** Item navigasi utama (FloatingBar). `end: true` membuat "/" hanya aktif di beranda. */
export const NAV_ITEMS = [
  { to: '/', label: 'Beranda', icon: FiHome, end: true },
  { to: '/journal', label: 'Jurnal', icon: FiBookOpen },
  { to: '/reports', label: 'Laporan', icon: FiBarChart2 },
  { to: '/statistics', label: 'Statistik', icon: FiActivity },
]

/**
 * Menu Toko: satu item per halaman. Tampil di sidebar utama bila "Menu Toko" di Pengaturan Usaha dinyalakan.
 * Setiap item punya rute sendiri (/shop, /shop/produk, ...), jadi tautan langsung dan tombol kembali tetap bekerja.
 */
export const SHOP_SIDEBAR_SECTION = {
  id: 'toko',
  label: 'Toko',
  items: [
    { id: 'toko-kasir', label: 'Kasir', icon: FiShoppingCart, to: '/shop' },
    { id: 'toko-produk', label: 'Produk & stok', icon: FiPackage, to: '/shop/produk' },
    { id: 'toko-riwayat', label: 'Riwayat transaksi', icon: FiClock, to: '/shop/riwayat' },
    { id: 'toko-shift', label: 'Shift & kas', icon: FiUserCheck, to: '/shop/shift' },
    { id: 'toko-pelanggan', label: 'Pelanggan & piutang', icon: FiUsers, to: '/shop/pelanggan' },
    { id: 'toko-laporan', label: 'Laporan kasir', icon: FiBarChart2, to: '/shop/laporan' },
    { id: 'toko-pengaturan', label: 'Pengaturan toko', icon: FiSettings, to: '/shop/pengaturan' },
  ],
}

/** Tujuan tombol utama (+) di floating bar. */
export const PRIMARY_ACTION = { to: '/journal/new', label: 'Jurnal Baru', icon: FiPlus }

/**
 * Navigasi Sidebar - dikelompokkan per label seksi (tanpa sub-kategori/accordion).
 * - `to`        : rute internal (klik → navigasi). Aktif = pencocokan persis dengan rute saat ini.
 * - Semua item kini punya halaman.
 */
export const SIDEBAR_SECTIONS = [
  {
    id: 'menu',
    label: 'Menu',
    items: [
      { id: 'beranda', label: 'Beranda', icon: FiHome, to: '/' },
      { id: 'statistik', label: 'Statistik', icon: FiActivity, to: '/statistics' },
      { id: 'data', label: 'Cadangkan & Pulihkan', icon: FiDatabase, to: '/storage' },
      { id: 'kalender', label: 'Kalender', icon: FiCalendar, to: '/calendar' },
    ],
  },
  {
    id: 'jurnal',
    label: 'Jurnal',
    items: [
      { id: 'jurnal-daftar', label: 'Daftar Jurnal', icon: FiBook, to: '/journal' },
      { id: 'jurnal-buat', label: 'Buat Jurnal', icon: FiFilePlus, to: '/journal/new' },
      { id: 'jurnal-buku-besar', label: 'Buku Besar', icon: FiLayers, to: '/journal/ledger' },
      { id: 'jurnal-akun', label: 'Bagan Akun', icon: FiBook, to: '/journal/accounts' },
      { id: 'jurnal-penyesuaian', label: 'Penyesuaian', icon: FiFilePlus, to: '/journal/adjustment' },
      { id: 'jurnal-bank', label: 'Bank & Kas Kecil', icon: FiDollarSign, to: '/banking' },
      { id: 'jurnal-tax', label: 'PPh final UMKM', icon: FiPercent, to: '/tax' },
      { id: 'jurnal-payroll', label: 'Payroll', icon: FiDollarSign, to: '/payroll' },
      { id: 'jurnal-stok', label: 'Stok Barang', icon: FiLayers, to: '/inventory' },
      { id: 'jurnal-aset', label: 'Aset & Penyusutan', icon: FiLayers, to: '/assets' },
      { id: 'jurnal-tutup', label: 'Tutup Periode', icon: FiCalendar, to: '/journal/closing' },
    ],
  },
  {
    id: 'laporan',
    label: 'Laporan',
    items: [
      { id: 'laporan-neraca', label: 'Neraca', icon: FiPieChart, to: '/reports/balance-sheet' },
      { id: 'laporan-laba-rugi', label: 'Laba Rugi', icon: FiTrendingUp, to: '/reports/income-statement' },
      { id: 'laporan-arus-kas', label: 'Arus Kas', icon: FiActivity, to: '/reports/cash-flow' },
      { id: 'laporan-perubahan-modal', label: 'Perubahan Modal', icon: FiTrendingUp, to: '/reports/equity-changes' },
      { id: 'laporan-neraca-saldo', label: 'Neraca Saldo', icon: FiLayers, to: '/reports/trial-balance' },
      { id: 'laporan-anggaran', label: 'Anggaran & Rasio', icon: FiBarChart2, to: '/reports/budget' },
      { id: 'laporan-semua', label: 'Semua Laporan', icon: FiBarChart2, to: '/reports' },
    ],
  },
  {
    id: 'kalkulator',
    label: 'Kalkulator',
    items: [
      { id: 'kalkulator-biasa', label: 'Kalkulator Biasa', icon: MdCalculate, to: '/calculator' },
      { id: 'kalkulator-ppn', label: 'Kalkulator PPN', icon: FiPercent, to: '/calculator/ppn' },
      { id: 'kalkulator-diskon', label: 'Kalkulator Diskon & Margin', icon: FiTag, to: '/calculator/discount' },
      { id: 'konversi-mata-uang', label: 'Konversi USD / IDR', icon: FiDollarSign, to: '/tools/currency' },
      { id: 'kalkulator-keuntungan', label: 'Pembagian Keuntungan', icon: FiPercent, to: '/tools/pembagian-keuntungan' },
      { id: 'konversi-satuan', label: 'Konversi Satuan', icon: FiRepeat, to: '/tools/konversi-satuan' },
    ],
  },
  {
    id: 'bantuan', label: 'Bantuan', items: [
      { id: 'faq', label: 'Pusat Bantuan & FAQ', icon: FiHelpCircle, to: '/help' },
      { id: 'lapor-bug', label: 'Lapor Bug', icon: FiMessageSquare, to: '/help/bug' },
    ],
  },
]

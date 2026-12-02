/**
 * Daftar aksi cepat di Dashboard.
 * `to` = rute internal; seluruh 18 aksi kini punya halaman.
 * Urutan tampil di Dashboard dapat diatur user (drag) dan disimpan di localStorage.
 */
import {
  FiPlusCircle,
  FiFileText,
  FiBook,
  FiBarChart2,
  FiPieChart,
  FiTrendingUp,
  FiActivity,
  FiRepeat,
  FiClipboard,
  FiUsers,
  FiCreditCard,
  FiCamera,
  FiTag,
  FiCalendar,
  FiDownload,
  FiHardDrive,
  FiSettings,
} from 'react-icons/fi'
import { MdCalculate } from 'react-icons/md'

export const QUICK_ACTIONS = [
  { id: 'transaction', label: 'Transaksi', icon: FiPlusCircle, to: '/journal/new' },
  { id: 'invoice', label: 'Invoice', icon: FiFileText, to: '/invoice' },
  { id: 'ledger', label: 'Buku Besar', icon: FiBook, to: '/journal/ledger' },
  { id: 'reports', label: 'Laporan', icon: FiBarChart2, to: '/reports' },
  { id: 'balance', label: 'Neraca', icon: FiPieChart, to: '/reports/balance-sheet' },
  { id: 'profit-loss', label: 'Laba Rugi', icon: FiTrendingUp, to: '/reports/income-statement' },
  { id: 'cash-flow', label: 'Arus Kas', icon: FiActivity, to: '/reports/cash-flow' },
  { id: 'transfer', label: 'Transfer', icon: FiRepeat, to: '/transfer' },
  { id: 'bills', label: 'Tagihan', icon: FiClipboard, to: '/bills' },
  { id: 'receivable', label: 'Piutang', icon: FiUsers, to: '/receivable' },
  { id: 'payable', label: 'Hutang', icon: FiCreditCard, to: '/payable' },
  { id: 'scan', label: 'Scan Struk', icon: FiCamera, to: '/scan' },
  { id: 'categories', label: 'Kategori', icon: FiTag, to: '/categories' },
  { id: 'calendar', label: 'Kalender', icon: FiCalendar, to: '/calendar' },
  { id: 'calculator', label: 'Kalkulator', icon: MdCalculate, to: '/calculator' },
  { id: 'export', label: 'Ekspor', icon: FiDownload, to: '/export' },
  { id: 'backup', label: 'Cadangan', icon: FiHardDrive, to: '/storage' },
  { id: 'settings', label: 'Pengaturan', icon: FiSettings, to: '/settings' },
]

/** Maksimum ikon utama yang tampil di grid geser (2 baris). Total tile = 18 utama + 2 opsi = 20. */
export const MAX_VISIBLE_MAIN = 18

export const QUICK_ACTIONS_STORAGE_KEY = 'accupro.dashboard.quickActions'

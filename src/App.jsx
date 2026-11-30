import { lazy, useEffect } from 'react'
import { Routes, Route } from 'react-router'
import { listenDeepLink } from './services/tauriBridge.js'
import ProtectedRoute from './components/layout/ProtectedRoute.jsx'
import AppShell from './components/layout/AppShell.jsx'
import LoginPage from './pages/auth/LoginPage.jsx'
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage.jsx'))
const JournalListPage = lazy(() => import('./pages/journal/JournalListPage.jsx'))
const JournalCreatePage = lazy(() => import('./pages/journal/JournalCreatePage.jsx'))
const LedgerPage = lazy(() => import('./pages/journal/LedgerPage.jsx'))
const ReportsPage = lazy(() => import('./pages/reports/ReportsPage.jsx'))
const StatisticsPage = lazy(() => import('./pages/statistics/StatisticsPage.jsx'))
const ReportDetailPage = lazy(() => import('./pages/reports/ReportDetailPage.jsx'))
const CalculatorPage = lazy(() => import('./pages/calculator/CalculatorPage.jsx'))
const CalendarPage = lazy(() => import('./pages/tools/CalendarPage.jsx'))
const CategoriesPage = lazy(() => import('./pages/tools/CategoriesPage.jsx'))
const RecordsPage = lazy(() => import('./pages/tools/RecordsPage.jsx'))
const TransferPage = lazy(() => import('./pages/tools/TransferPage.jsx'))
const ScanPage = lazy(() => import('./pages/tools/ScanPage.jsx'))
const ExportPage = lazy(() => import('./pages/tools/ExportPage.jsx'))
const NotificationsPage = lazy(() => import('./pages/tools/NotificationsPage.jsx'))
const StoragePage = lazy(() => import('./pages/settings/StoragePage.jsx'))
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage.jsx'))
const BusinessPage = lazy(() => import('./pages/settings/BusinessPage.jsx'))
const FormatPage = lazy(() => import('./pages/settings/FormatPage.jsx'))
const FiscalPage = lazy(() => import('./pages/settings/FiscalPage.jsx'))
const CloudPage = lazy(() => import('./pages/settings/CloudPage.jsx'))
const SecurityPage = lazy(() => import('./pages/settings/SecurityPage.jsx'))
const DataPage = lazy(() => import('./pages/settings/DataPage.jsx'))
const CurrencyConverterPage = lazy(() => import('./pages/tools/CurrencyConverterPage.jsx'))
const HelpPage = lazy(() => import('./pages/help/HelpPage.jsx'))
const BugReportPage = lazy(() => import('./pages/help/BugReportPage.jsx'))
import NotFoundPage from './pages/NotFoundPage.jsx'

/**
 * Konfigurasi React Router v8 & listener Deep Link Google.
 *
 * Semua rute berada di bawah ProtectedRoute + AppShell kecuali /login.
 * Jurnal, laporan, kalkulator, kalender, administrasi, ekspor, setelan.
 */
export default function App() {
  // Listener deep link (mis. callback login Google dari browser) — hanya aktif di app Tauri.
  useEffect(() => {
    let unlisten
    let disposed = false

    listenDeepLink((url) => {
      // TODO: teruskan URL ke authService untuk menukar kode OAuth menjadi sesi.
      console.info('[deep-link]', url)
    }).then((stop) => {
      if (disposed) stop()
      else unlisten = stop
    })

    return () => {
      disposed = true
      unlisten?.()
    }
  }, [])

  return (
    <Routes>
      {/* Publik */}
      <Route path="/login" element={<LoginPage />} />

      {/* Butuh sesi lokal */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="journal" element={<JournalListPage />} />
          <Route path="journal/new" element={<JournalCreatePage />} />
          <Route path="journal/ledger" element={<LedgerPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="statistics" element={<StatisticsPage />} />
          <Route path="reports/balance-sheet" element={<ReportDetailPage kind="balance" />} />
          <Route path="reports/income-statement" element={<ReportDetailPage kind="income" />} />
          <Route path="reports/cash-flow" element={<ReportDetailPage kind="cash" />} />
          <Route path="calculator" element={<CalculatorPage kind="basic" />} />
          <Route path="calculator/ppn" element={<CalculatorPage kind="ppn" />} />
          <Route path="calculator/discount" element={<CalculatorPage kind="discount" />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="invoice" element={<RecordsPage kind="invoice" />} />
          <Route path="bills" element={<RecordsPage kind="bills" />} />
          <Route path="receivable" element={<RecordsPage kind="receivable" />} />
          <Route path="payable" element={<RecordsPage kind="payable" />} />
          <Route path="transfer" element={<TransferPage />} />
          <Route path="scan" element={<ScanPage />} />
          <Route path="categories" element={<CategoriesPage />} />
          <Route path="export" element={<ExportPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="storage" element={<StoragePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="settings/business" element={<BusinessPage />} />
          <Route path="settings/format" element={<FormatPage />} />
          <Route path="settings/fiscal" element={<FiscalPage />} />
          <Route path="settings/cloud" element={<CloudPage />} />
          <Route path="settings/security" element={<SecurityPage />} />
          <Route path="settings/data" element={<DataPage />} />
          <Route path="tools/currency" element={<CurrencyConverterPage />} />
          <Route path="help" element={<HelpPage />} />
          <Route path="help/bug" element={<BugReportPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

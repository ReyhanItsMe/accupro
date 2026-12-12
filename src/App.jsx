import { lazy, useEffect } from 'react'
import { Routes, Route, useNavigate } from 'react-router'
import ProtectedRoute from './components/layout/ProtectedRoute.jsx'
import AppShell from './components/layout/AppShell.jsx'
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage.jsx'))
const JournalListPage = lazy(() => import('./pages/journal/JournalListPage.jsx'))
const JournalCreatePage = lazy(() => import('./pages/journal/JournalCreatePage.jsx'))
const LedgerPage = lazy(() => import('./pages/journal/LedgerPage.jsx'))
const AccountsPage = lazy(() => import('./pages/journal/AccountsPage.jsx'))
const PeriodClosePage = lazy(() => import('./pages/journal/PeriodClosePage.jsx'))
const AdjustmentPage = lazy(() => import('./pages/journal/AdjustmentPage.jsx'))
const TrialBalancePage = lazy(() => import('./pages/reports/TrialBalancePage.jsx'))
const EquityChangesPage = lazy(() => import('./pages/reports/EquityChangesPage.jsx'))
const BudgetPage = lazy(() => import('./pages/reports/BudgetPage.jsx'))
const ReportsPage = lazy(() => import('./pages/reports/ReportsPage.jsx'))
const StatisticsPage = lazy(() => import('./pages/statistics/StatisticsPage.jsx'))
const ReportDetailPage = lazy(() => import('./pages/reports/ReportDetailPage.jsx'))
const CalculatorPage = lazy(() => import('./pages/calculator/CalculatorPage.jsx'))
const CalendarPage = lazy(() => import('./pages/tools/CalendarPage.jsx'))
const CategoriesPage = lazy(() => import('./pages/tools/CategoriesPage.jsx'))
const RecordsPage = lazy(() => import('./pages/tools/RecordsPage.jsx'))
const OpenItemsPage = lazy(() => import('./pages/tools/OpenItemsPage.jsx'))
const BankingPage = lazy(() => import('./pages/tools/BankingPage.jsx'))
const PayrollPage = lazy(() => import('./pages/tools/PayrollPage.jsx'))
const TaxPage = lazy(() => import('./pages/tools/TaxPage.jsx'))
const InventoryPage = lazy(() => import('./pages/tools/InventoryPage.jsx'))
const FixedAssetsPage = lazy(() => import('./pages/tools/FixedAssetsPage.jsx'))
const TransferPage = lazy(() => import('./pages/tools/TransferPage.jsx'))
const ScanPage = lazy(() => import('./pages/tools/ScanPage.jsx'))
const ExportPage = lazy(() => import('./pages/tools/ExportPage.jsx'))
const NotificationsPage = lazy(() => import('./pages/tools/NotificationsPage.jsx'))
import SettingsFrame from './components/layout/SettingsFrame.jsx'
const StoragePage = lazy(() => import('./pages/settings/StoragePage.jsx'))
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage.jsx'))
const BusinessPage = lazy(() => import('./pages/settings/BusinessPage.jsx'))
const ShopPage = lazy(() => import('./pages/shop/ShopPage.jsx'))
const FormatPage = lazy(() => import('./pages/settings/FormatPage.jsx'))
const FiscalPage = lazy(() => import('./pages/settings/FiscalPage.jsx'))
const SecurityPage = lazy(() => import('./pages/settings/SecurityPage.jsx'))
const UpdatePage = lazy(() => import('./pages/settings/UpdatePage.jsx'))
const DataPage = lazy(() => import('./pages/settings/DataPage.jsx'))
const TrashPage = lazy(() => import('./pages/settings/TrashPage.jsx'))
const CurrencyConverterPage = lazy(() => import('./pages/tools/CurrencyConverterPage.jsx'))
const CostingPage = lazy(() => import('./pages/tools/CostingPage.jsx'))
const UnitConverterPage = lazy(() => import('./pages/tools/UnitConverterPage.jsx'))
const HelpPage = lazy(() => import('./pages/help/HelpPage.jsx'))
const BugReportPage = lazy(() => import('./pages/help/BugReportPage.jsx'))
import NotFoundPage from './pages/NotFoundPage.jsx'

function NotificationActionBridge() {
  const navigate = useNavigate()
  useEffect(() => {
    const openReminder = event => {
      const path = event.detail?.path
      if (['/notifications', '/storage', '/settings'].includes(path)) navigate(path)
    }
    window.addEventListener('accupro:notification-opened', openReminder)
    void import('./services/localNotifications.js').then(({ registerNotificationActionListener }) => registerNotificationActionListener()).catch(() => {})
    return () => window.removeEventListener('accupro:notification-opened', openReminder)
  }, [navigate])
  return null
}

/** Semua rute di belakang gerbang keamanan lokal (PIN/biometrik, opsional). */
export default function App() {
  return (
    <>
      <NotificationActionBridge />
      <Routes>
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="journal" element={<JournalListPage />} />
          <Route path="journal/new" element={<JournalCreatePage />} />
          <Route path="journal/ledger" element={<LedgerPage />} />
          <Route path="journal/accounts" element={<AccountsPage />} />
          <Route path="journal/closing" element={<PeriodClosePage />} />
          <Route path="journal/adjustment" element={<AdjustmentPage />} />
          <Route path="reports/trial-balance" element={<TrialBalancePage />} />
          <Route path="reports/equity-changes" element={<EquityChangesPage />} />
          <Route path="reports/budget" element={<BudgetPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="statistics" element={<StatisticsPage />} />
          <Route path="reports/balance-sheet" element={<ReportDetailPage kind="balance" />} />
          <Route path="reports/income-statement" element={<ReportDetailPage kind="income" />} />
          <Route path="reports/cash-flow" element={<ReportDetailPage kind="cash" />} />
          <Route path="calculator" element={<CalculatorPage kind="basic" />} />
          <Route path="calculator/ppn" element={<CalculatorPage kind="ppn" />} />
          <Route path="calculator/discount" element={<CalculatorPage kind="discount" />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="invoice" element={<OpenItemsPage kind="AR" mode="invoice" />} />
          <Route path="bills" element={<OpenItemsPage kind="AP" mode="bill" />} />
          <Route path="receivable" element={<OpenItemsPage kind="AR" mode="receivable" />} />
          <Route path="payable" element={<OpenItemsPage kind="AP" mode="payable" />} />
          <Route path="tools/legacy/invoice" element={<RecordsPage kind="invoice" archive />} />
          <Route path="tools/legacy/bills" element={<RecordsPage kind="bills" archive />} />
          <Route path="tools/legacy/receivable" element={<RecordsPage kind="receivable" archive />} />
          <Route path="tools/legacy/payable" element={<RecordsPage kind="payable" archive />} />
          <Route path="transfer" element={<TransferPage />} />
          <Route path="banking" element={<BankingPage />} />
          <Route path="payroll" element={<PayrollPage />} />
          <Route path="tax" element={<TaxPage />} />
          <Route path="inventory" element={<InventoryPage />} />
          <Route path="assets" element={<FixedAssetsPage />} />
          <Route path="scan" element={<ScanPage />} />
          <Route path="categories" element={<CategoriesPage />} />
          <Route path="export" element={<ExportPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="storage" element={<SettingsFrame><StoragePage /></SettingsFrame>} />
          <Route path="settings" element={<SettingsFrame><SettingsPage /></SettingsFrame>} />
          <Route path="settings/business" element={<SettingsFrame><BusinessPage /></SettingsFrame>} />
          <Route path="shop" element={<ShopPage section="kasir" />} />
          <Route path="shop/produk" element={<ShopPage section="produk" />} />
          <Route path="shop/riwayat" element={<ShopPage section="riwayat" />} />
          <Route path="shop/shift" element={<ShopPage section="shift" />} />
          <Route path="shop/pelanggan" element={<ShopPage section="pelanggan" />} />
          <Route path="shop/laporan" element={<ShopPage section="laporan" />} />
          <Route path="shop/pengaturan" element={<ShopPage section="pengaturan" />} />
          <Route path="settings/format" element={<SettingsFrame><FormatPage /></SettingsFrame>} />
          <Route path="settings/fiscal" element={<SettingsFrame><FiscalPage /></SettingsFrame>} />
          <Route path="settings/security" element={<SettingsFrame><SecurityPage /></SettingsFrame>} />
          <Route path="settings/update" element={<SettingsFrame><UpdatePage /></SettingsFrame>} />
          <Route path="settings/data" element={<SettingsFrame><DataPage /></SettingsFrame>} />
          <Route path="settings/trash" element={<SettingsFrame><TrashPage /></SettingsFrame>} />
          <Route path="tools/currency" element={<CurrencyConverterPage />} />
          <Route path="tools/pembagian-keuntungan" element={<CostingPage />} />
          <Route path="tools/konversi-satuan" element={<UnitConverterPage />} />
          <Route path="help" element={<HelpPage />} />
          <Route path="help/bug" element={<BugReportPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute />}><Route path="*" element={<NotFoundPage />} /></Route>
      </Routes>
    </>
  )
}

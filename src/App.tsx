import { BrowserRouter, Navigate, Routes, Route, useParams, useSearchParams } from 'react-router-dom';
import Layout from './components/Layout';
import ThemeSync from './components/ThemeSync';
import Dashboard from './pages/Dashboard';
import Transactions from './pages/Transactions';
import TransactionDetail from './pages/TransactionDetail';
import StatsInsights from './pages/StatsInsights';
import AddTransactionSheetRoute from './pages/AddTransactionSheetRoute';
import Settings from './pages/Settings';
import ExtractionRulesSettings from './pages/ExtractionRulesSettings';
import RecurringRulesSettings from './pages/RecurringRulesSettings';
import CsvToolsSettings from './pages/CsvToolsSettings';
import BackupRestoreSettings from './pages/BackupRestoreSettings';
import BudgetsSettings from './pages/BudgetsSettings';
import AccountsSettings from './pages/AccountsSettings';
import CategoriesSettings from './pages/CategoriesSettings';
import SmsSettings from './pages/SmsSettings';
import LockSettings from './pages/LockSettings';
import SyncSettings from './pages/SyncSettings';
import Goals from './pages/Goals';
import Loans from './pages/Loans';
import Investments from './pages/Investments';
import BillCalendar from './pages/BillCalendar';
import Breakdown from './pages/Breakdown';
import AppLockScreen from './components/AppLockScreen';
import People from './pages/People';
import PersonDetail from './pages/PersonDetail';
import Landing from './pages/Landing';
import NativeDeepLinks from './components/NativeDeepLinks';
import { useNativeBackButton } from './hooks/useNativeBackButton';
import { getRouterBasename } from './lib/router';

/** /reports?month=… and /reports/year/2026 now live on the Insights page. */
function ReportRedirect() {
  const { year } = useParams<{ year?: string }>();
  const [params] = useSearchParams();
  const month = params.get('month');
  const target = year ? `/stats?view=year&year=${year}` : `/stats?view=month${month ? `&month=${month}` : ''}`;
  return <Navigate to={target} replace />;
}

function AppRoutes() {
  useNativeBackButton();

  return (
    <>
      <NativeDeepLinks />
      <Routes>
        <Route path="/landing" element={<Landing />} />
        <Route path="/" element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="transactions" element={<Transactions />} />
          <Route path="transactions/:id" element={<TransactionDetail />} />
          <Route path="stats" element={<StatsInsights />} />
          <Route path="add" element={<AddTransactionSheetRoute />} />
          <Route path="add-expense" element={<AddTransactionSheetRoute />} />
          <Route path="settings" element={<Settings />} />
          <Route path="people" element={<People />} />
          <Route path="people/:id" element={<PersonDetail />} />
          <Route path="settings/people" element={<Navigate to="/people" replace />} />
          <Route path="settings/accounts" element={<AccountsSettings />} />
          <Route path="settings/categories" element={<CategoriesSettings />} />
          <Route path="settings/sms" element={<SmsSettings />} />
          <Route path="settings/budgets" element={<BudgetsSettings />} />
          <Route path="settings/extraction-rules" element={<ExtractionRulesSettings />} />
          <Route path="settings/recurring" element={<RecurringRulesSettings />} />
          <Route path="settings/csv" element={<CsvToolsSettings />} />
          <Route path="settings/backup" element={<BackupRestoreSettings />} />
          <Route path="settings/lock" element={<LockSettings />} />
          <Route path="settings/sync" element={<SyncSettings />} />
          <Route path="goals" element={<Goals />} />
          <Route path="loans" element={<Loans />} />
          <Route path="investments" element={<Investments />} />
          <Route path="calendar" element={<BillCalendar />} />
          <Route path="stats/category/:id" element={<Breakdown by="category" />} />
          <Route path="stats/merchant/:id" element={<Breakdown by="merchant" />} />
          {/* Older links to the separate report pages */}
          <Route path="reports" element={<ReportRedirect />} />
          <Route path="reports/year/:year" element={<ReportRedirect />} />
          <Route path="trends" element={<Navigate to="/stats?view=trends" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </>
  );
}

function App() {
  return (
    <BrowserRouter basename={getRouterBasename()}>
      <ThemeSync />
      <AppRoutes />
      <AppLockScreen />
    </BrowserRouter>
  );
}

export default App;

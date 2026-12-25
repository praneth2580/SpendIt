import { Outlet } from 'react-router-dom';
import { useRecurringBackground } from '../hooks/useRecurringBackground';
import { useAutoBackup } from '../hooks/useAutoBackup';
import { useBudgetWidget } from '../hooks/useBudgetWidget';
import { useDriveSync } from '../hooks/useDriveSync';
import { useBillReminders } from '../hooks/useBillReminders';
import { useUpiSmsListener } from '../hooks/useUpiSmsListener';
import TopAppBar from './TopAppBar';
import BottomNavBar from './BottomNavBar';
import UpiImportSheet from './UpiImportSheet';
import RecurringImportSheet from './RecurringImportSheet';
import SavedToast from './SavedToast';
import PwaUpdateBanner from './PwaUpdateBanner';

export default function Layout() {
  useUpiSmsListener();
  useRecurringBackground();
  useBudgetWidget();
  useAutoBackup();
  useDriveSync();
  useBillReminders();

  return (
    <div className="relative min-h-screen bg-app text-fg">
      <TopAppBar />
      <main className="app-main relative mx-auto w-full max-w-5xl px-4 md:px-8">
        <div className="flex flex-col">
          <Outlet />
        </div>
      </main>
      <BottomNavBar />
      <UpiImportSheet />
      <RecurringImportSheet />
      <SavedToast />
      <PwaUpdateBanner />
    </div>
  );
}

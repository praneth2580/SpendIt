import { useEffect, useMemo } from 'react';
import { useAppSelector } from '../store/hooks';
import { isAndroid } from '../lib/capacitor';
import { getLearnedCategories, getLearnedNames, getTopCategories } from '../lib/learnedNames';
import { importSms } from '../lib/smsImport';
import { syncNativeSmsSettings } from '../lib/spendtBackgroundSync';
import { onUpiSms } from '../lib/upiSms';

/** Imports payment messages on start, on return to the app, and as they arrive. */
export function useUpiSmsListener() {
  const hydrated = useAppSelector((state) => state.app.hydrated);
  const smsAutoImport = useAppSelector((state) => state.app.settings.smsAutoImport);
  const smsImportMode = useAppSelector((state) => state.app.settings.smsImportMode);
  const transactions = useAppSelector((state) => state.app.transactions);
  const categories = useAppSelector((state) => state.app.categories);
  const learned = useMemo(
    () => ({
      names: getLearnedNames(transactions),
      categories: getLearnedCategories(transactions, categories),
      topCategories: getTopCategories(transactions, categories),
    }),
    [transactions, categories],
  );
  const askingId = useAppSelector((state) => state.app.pendingUpiImport?.id);

  useEffect(() => {
    if (hydrated) void syncNativeSmsSettings({ smsAutoImport, smsImportMode }, learned);
  }, [hydrated, smsAutoImport, smsImportMode, learned]);

  useEffect(() => {
    // Also runs when a question was answered, to ask the next one.
    if (hydrated && isAndroid && !askingId) void importSms();
  }, [askingId, hydrated]);

  useEffect(() => {
    if (!hydrated || !isAndroid) return;
    const handles = [
      onUpiSms(() => void importSms()),
      import('@capacitor/app').then(({ App }) =>
        App.addListener('appStateChange', ({ isActive }) => {
          if (isActive) void importSms();
        }),
      ),
    ];
    // Messages that arrived while the listeners were being set up.
    void Promise.all(handles).then(() => importSms());
    return () => {
      for (const handle of handles) void handle.then((h) => h.remove());
    };
  }, [hydrated]);
}

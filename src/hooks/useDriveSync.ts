import { useEffect } from 'react';
import { isNative } from '../lib/capacitor';
import { syncNow, useSyncStatus } from '../lib/sync';
import { useAppSelector } from '../store/hooks';

/** Waits for a few quick changes in a row to finish. */
const AFTER_CHANGE_MS = 5000;
/** While the app stays open, other devices' changes still come in. */
const EVERY_MS = 5 * 60 * 1000;

const quietly = (options?: Parameters<typeof syncNow>[0]) => void syncNow(options).catch(() => undefined);

/** Syncs on start, on return to the app, every few minutes, and soon after each change. */
export function useDriveSync() {
  const hydrated = useAppSelector((state) => state.app.hydrated);
  const { connected } = useSyncStatus();
  const active = hydrated && Boolean(connected);
  const transactions = useAppSelector((state) => state.app.transactions);
  const categories = useAppSelector((state) => state.app.categories);
  const accounts = useAppSelector((state) => state.app.accounts);
  const budgets = useAppSelector((state) => state.app.budgets);
  const people = useAppSelector((state) => state.app.people);
  const recurringRules = useAppSelector((state) => state.app.recurringRules);
  const extractionRules = useAppSelector((state) => state.app.extractionRules);
  const settings = useAppSelector((state) => state.app.settings);

  useEffect(() => {
    if (!active) return;
    quietly();
    const timer = window.setInterval(() => quietly(), EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') quietly();
      // Send what changed before the app may be closed.
      else quietly({ onlyIfChanged: true });
    };
    const listener = isNative
      ? import('@capacitor/app').then(({ App }) =>
          App.addListener('appStateChange', ({ isActive }) =>
            isActive ? quietly() : quietly({ onlyIfChanged: true }),
          ),
        )
      : undefined;
    if (!isNative) document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      void listener?.then((handle) => handle.remove());
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    // Changes that came from sync itself find nothing new and stop there.
    const timer = window.setTimeout(() => quietly({ onlyIfChanged: true }), AFTER_CHANGE_MS);
    return () => window.clearTimeout(timer);
  }, [
    active,
    transactions,
    categories,
    accounts,
    budgets,
    people,
    recurringRules,
    extractionRules,
    settings,
  ]);
}

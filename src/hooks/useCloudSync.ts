import { useEffect, useRef } from 'react';
import { isAndroid } from '../lib/capacitor';
import { isSyncLinked, syncNow } from '../lib/cloudSync';
import { useAppSelector } from '../store/hooks';

/** Lets a burst of edits finish first. */
const AFTER_CHANGE_MS = 4000;
/** Picks up other phones' changes while the app stays open. */
const EVERY_MS = 5 * 60_000;

/** Syncs on start, when the app is opened or left, every few minutes, and after changes. */
export function useCloudSync() {
  const app = useAppSelector((s) => s.app);
  const { hydrated } = app;
  const started = useRef(false);
  const data = [
    app.transactions,
    app.categories,
    app.accounts,
    app.budgets,
    app.people,
    app.recurringRules,
    app.extractionRules,
    app.goals,
    app.loans,
    app.settings,
  ];

  useEffect(() => {
    if (!hydrated || !isAndroid) return;
    const quietly = () => {
      if (isSyncLinked()) void syncNow().catch(() => undefined);
    };
    quietly();
    const timer = window.setInterval(quietly, EVERY_MS);
    const listener = import('@capacitor/app').then(({ App }) =>
      App.addListener('appStateChange', quietly),
    );
    return () => {
      window.clearInterval(timer);
      void listener.then((handle) => handle.remove());
    };
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated || !isAndroid) return;
    // The first run is the start-up sync above.
    if (!started.current) {
      started.current = true;
      return;
    }
    if (!isSyncLinked()) return;
    const timer = window.setTimeout(() => void syncNow().catch(() => undefined), AFTER_CHANGE_MS);
    return () => window.clearTimeout(timer);
    // `data` changes whenever anything that syncs does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, ...data]);
}

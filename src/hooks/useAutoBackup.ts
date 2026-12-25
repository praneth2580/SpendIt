import { useEffect } from 'react';
import { backUpIfDue } from '../lib/backup';
import { isAndroid } from '../lib/capacitor';
import { useAppSelector } from '../store/hooks';

/** Lets the app finish starting before it does this. */
const DELAY_MS = 3000;

export function useAutoBackup() {
  const hydrated = useAppSelector((state) => state.app.hydrated);

  useEffect(() => {
    if (!hydrated || !isAndroid) return;
    const timer = window.setTimeout(() => void backUpIfDue(), DELAY_MS);
    const listener = import('@capacitor/app').then(({ App }) =>
      // Also on leaving, so what was just added is saved before the app might be closed.
      App.addListener('appStateChange', () => void backUpIfDue()),
    );
    return () => {
      window.clearTimeout(timer);
      void listener.then((handle) => handle.remove());
    };
  }, [hydrated]);
}

import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { isNative } from '../lib/capacitor';
import { importSms } from '../lib/smsImport';
import { refreshRecurring } from '../store/appSlice';
import { store } from '../store';

/** "com.spendt.app://app/add?type=expense" becomes "/add?type=expense". */
function toAppPath(url: string): string | null {
  // Not `new URL()`: older Android WebViews treat the host of a custom scheme as part of the path.
  const match = /^[a-z][\w+.-]*:\/\/[^/?#]*([^#]*)/i.exec(url);
  if (!match) return null;
  const path = match[1]!;
  return path.startsWith('/') ? path : `/${path}`;
}

function hasRecurringQuery(path: string): boolean {
  try {
    const u = new URL(path, 'https://local.invalid');
    return u.searchParams.has('recurringRule') || u.searchParams.has('recurringPending');
  } catch {
    return path.includes('recurringRule=') || path.includes('recurringPending=');
  }
}

async function whenHydrated(): Promise<void> {
  if (store.getState().app.hydrated) return;
  await new Promise<void>((resolve) => {
    const unsubscribe = store.subscribe(() => {
      if (!store.getState().app.hydrated) return;
      unsubscribe();
      resolve();
    });
  });
}

/** Makes sure what the link points to exists. Returns the page to open. */
async function prepareDeepLink(path: string): Promise<string> {
  if (path.startsWith('/transactions/sms-')) {
    await whenHydrated();
    await importSms();
    // The payment may have been in the app already, under another id.
    const smsId = path.slice('/transactions/'.length);
    const existing = store.getState().app.transactions.find((tx) => tx.smsId === smsId);
    if (existing) return `/transactions/${existing.id}`;
  } else if (hasRecurringQuery(path)) {
    await whenHydrated();
    await store.dispatch(refreshRecurring());
  }
  return path;
}

export default function NativeDeepLinks() {
  const navigate = useNavigate();
  // `navigate` changes with every page. Listening again each time would miss links in between
  // and open the launch link again.
  const navigateRef = useRef(navigate);
  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    if (!isNative) return;
    let remove: (() => void) | null = null;
    let stopped = false;

    const open = async (url: string) => {
      const link = toAppPath(url);
      if (!link) return;
      const path = await prepareDeepLink(link);
      // A cold start reports the same link twice. Opening it twice would leave a second add
      // screen behind the first, so closing or saving would seem to do nothing.
      if (`${window.location.pathname}${window.location.search}` === path) return;
      navigateRef.current(path, { replace: window.location.pathname.startsWith('/add') });
    };

    const run = async () => {
      const { App } = await import('@capacitor/app');

      // Handle cold-start URL (widget / external deep link).
      try {
        const launch = await App.getLaunchUrl();
        if (launch?.url) await open(launch.url);
      } catch {
        // ignore
      }

      const listener = await App.addListener('appUrlOpen', (event) => {
        void open(event.url);
      });
      remove = () => void listener.remove();
      if (stopped) remove();
    };

    void run();
    return () => {
      stopped = true;
      remove?.();
    };
  }, []);

  return null;
}


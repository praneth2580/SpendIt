import { registerSW } from 'virtual:pwa-register';
import { isNative } from './capacitor';

let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined;

/**
 * Only the website needs a service worker. In development it intercepts Vite's URLs, and in the
 * Android app it would keep serving the previous version after an update.
 */
export async function removeUnneededServiceWorkers() {
  if (!import.meta.env.DEV && !isNative) return;
  if (!('serviceWorker' in navigator)) return;

  const registrations = await navigator.serviceWorker.getRegistrations();
  if (registrations.length === 0) return;

  await Promise.all(registrations.map((registration) => registration.unregister()));
  const cacheNames = await caches.keys();
  await Promise.all(cacheNames.map((name) => caches.delete(name)));
  console.info('[pwa] unregistered', registrations.length, 'service worker(s)');
}

export function initPwa() {
  if (import.meta.env.DEV || isNative) return;

  updateSW = registerSW({
    immediate: true,
    onRegisterError(error) {
      console.warn('[pwa] service worker registration failed', error);
    },
    onRegistered(registration) {
      if (registration) {
        setInterval(() => void registration.update(), 60 * 60 * 1000);
      }
    },
    onNeedRefresh() {
      window.dispatchEvent(new CustomEvent('spendt:pwa-update'));
    },
  });
}

export async function applyPwaUpdate() {
  await updateSW?.(true);
}

export function isStandaloneDisplay(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator &&
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone))
  );
}

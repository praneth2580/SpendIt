import { Capacitor } from '@capacitor/core';
import type { BackButtonListenerEvent } from '@capacitor/app';

export const isNative = Capacitor.isNativePlatform();
export const isAndroid = Capacitor.getPlatform() === 'android';

/** Status bar text must contrast with the page behind it. */
export async function syncStatusBarStyle() {
  if (!isNative) return;
  const { StatusBar, Style } = await import('@capacitor/status-bar');
  const dark = document.documentElement.classList.contains('dark');
  await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => undefined);
}

/** Native shell setup only — no-op on web/PWA. */
export async function initCapacitor() {
  if (!isNative) return;

  try {
    const [{ StatusBar }, { Keyboard, KeyboardResize }, { SplashScreen }] =
      await Promise.all([
        import('@capacitor/status-bar'),
        import('@capacitor/keyboard'),
        import('@capacitor/splash-screen'),
      ]);

    await StatusBar.setOverlaysWebView({ overlay: true });
    await syncStatusBarStyle();
    await StatusBar.setBackgroundColor({ color: '#00000000' });

    if (Capacitor.getPlatform() === 'ios') {
      await Keyboard.setResizeMode({ mode: KeyboardResize.Body });
    }

    await SplashScreen.hide();

    try {
      const { ensureRecurringNotificationPermission } = await import(
        './recurringNotifications'
      );
      await ensureRecurringNotificationPermission();
    } catch {
      // optional — notifications plugin may be unavailable on web assets
    }
  } catch (error) {
    console.warn('[capacitor] init failed, continuing into app', error);
    try {
      const { SplashScreen } = await import('@capacitor/splash-screen');
      await SplashScreen.hide();
    } catch {
      // ignore — web assets may not include native splash
    }
  }
}

export async function registerNativeBackButton(
  handler: (event: BackButtonListenerEvent) => void,
) {
  if (!isNative) return undefined;

  const { App } = await import('@capacitor/app');
  return App.addListener('backButton', handler);
}

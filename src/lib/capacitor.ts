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
  if (isAndroid) {
    await StatusBar.setBackgroundColor({ color: dark ? '#0c1512' : '#ebf0ec' }).catch(
      () => undefined,
    );
  }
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

    // Before Android 15 the page can't tell how tall the status bar is, so it must not sit under it.
    await StatusBar.setOverlaysWebView({ overlay: !isAndroid });
    await syncStatusBarStyle();

    if (Capacitor.getPlatform() === 'ios') {
      await Keyboard.setResizeMode({ mode: KeyboardResize.Body });
    }

    await SplashScreen.hide();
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

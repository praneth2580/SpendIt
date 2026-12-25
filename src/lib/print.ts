import { registerPlugin } from '@capacitor/core';
import { allowLeaving } from './appLock';
import { isAndroid } from './capacitor';

/** Android only (PrintPlugin.java). */
const Print = registerPlugin<{ print(options: { name: string }): Promise<void> }>('Print');

/**
 * Opens the print screen for the page showing, where it can be saved as a PDF. `name` becomes
 * the file name.
 */
export async function printPage(name: string) {
  // The print screen covers the app; coming back shouldn't ask for the PIN.
  allowLeaving();
  if (isAndroid) {
    await Print.print({ name });
    return;
  }
  const title = document.title;
  document.title = name;
  window.print();
  document.title = title;
}

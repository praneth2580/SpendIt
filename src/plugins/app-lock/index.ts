import { registerPlugin } from '@capacitor/core';

export interface AppLockPlugin {
  /** A fingerprint or face is set up on this phone */
  isAvailable(): Promise<{ available: boolean }>;
  /** Resolves when recognised; rejects when cancelled or failed */
  authenticate(options: { title: string }): Promise<void>;
}

/** Android only (AppLockPlugin.java). */
export const AppLock = registerPlugin<AppLockPlugin>('AppLock');

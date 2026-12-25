import { registerPlugin } from '@capacitor/core';

/** Android only (GoogleDrivePlugin.java). Browsers use Google's web sign-in instead. */
export interface GoogleDrivePlugin {
  /**
   * Access to the app's own Drive folder. Without `interactive` it fails with code
   * NEEDS_SIGN_IN instead of showing Google's screen.
   */
  authorize(options: { interactive: boolean }): Promise<{ accessToken: string }>;
  /** Forgets a token Google said was no longer good */
  clearToken(options: { token: string }): Promise<void>;
}

export const GoogleDrive = registerPlugin<GoogleDrivePlugin>('GoogleDrive');

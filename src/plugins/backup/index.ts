import { registerPlugin } from '@capacitor/core';

/** Android only (BackupPlugin.java). Browsers download files instead. */
export interface BackupPlugin {
  /** Asks where to save. `saved` is false when cancelled. */
  saveFile(options: { name: string; mimeType: string; content: string }): Promise<{ saved: boolean }>;
  /** No name when cancelled */
  pickFolder(): Promise<{ name?: string } | undefined>;
  forgetFolder(): Promise<void>;
  /**
   * Adds a file to the picked folder and removes automatic backups beyond `keep`. With `latest`,
   * replaces spendit-backup-latest.json instead and `name` is ignored.
   */
  writeBackup(options: BackupFile): Promise<void>;
  /**
   * Adds a file to Documents/SpendIt, which stays after the app is uninstalled. Rejects with
   * code NEEDS_PERMISSION on Android 9 and older until requestDocumentsAccess was granted.
   */
  writeToDocuments(options: BackupFile): Promise<{ path: string }>;
  requestDocumentsAccess(): Promise<{ granted: boolean }>;
  /** Asks for a backup file, starting in Documents/SpendIt. Empty when cancelled. */
  pickBackupFile(): Promise<{ name?: string; content?: string }>;
}

export type BackupFile = { name: string; content: string; keep: number; latest?: boolean };

export const Backup = registerPlugin<BackupPlugin>('Backup');

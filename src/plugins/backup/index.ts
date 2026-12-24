import { registerPlugin } from '@capacitor/core';

/** Android only (BackupPlugin.java). Browsers download files instead. */
export interface BackupPlugin {
  /** Asks where to save. `saved` is false when cancelled. */
  saveFile(options: { name: string; mimeType: string; content: string }): Promise<{ saved: boolean }>;
  /** No name when cancelled */
  pickFolder(): Promise<{ name?: string } | undefined>;
  forgetFolder(): Promise<void>;
  /** Adds a file to the picked folder and removes automatic backups beyond `keep` */
  writeBackup(options: { name: string; content: string; keep: number }): Promise<void>;
}

export const Backup = registerPlugin<BackupPlugin>('Backup');

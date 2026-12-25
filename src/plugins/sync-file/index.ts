import { registerPlugin } from '@capacitor/core';

/** Android only (SyncFilePlugin.java). */
export interface SyncFilePlugin {
  /** Asks where to make a new sync file. No name when cancelled. */
  create(options?: { name?: string }): Promise<{ name?: string }>;
  /** Asks for an existing sync file. No name when cancelled. */
  open(): Promise<{ name?: string }>;
  /** No name when no file is linked */
  info(): Promise<{ name?: string }>;
  /** Rejects with code NO_FILE, ACCESS_LOST or READ_FAILED */
  read(): Promise<{ content: string }>;
  /** Rejects with code NO_FILE, ACCESS_LOST or WRITE_FAILED */
  write(options: { content: string }): Promise<void>;
  /** Stops using the file; the file stays. */
  forget(): Promise<void>;
}

export const SyncFile = registerPlugin<SyncFilePlugin>('SyncFile');

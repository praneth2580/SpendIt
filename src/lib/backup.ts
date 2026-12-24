import { useSyncExternalStore } from 'react';
import { Backup } from '../plugins/backup';
import type { Transaction } from '../store/types';
import { isAndroid } from './capacitor';
import { exportFullDatabase } from './db';
import { saveFile } from './saveFile';

const KEY = 'spendt:backup';
const DAY = 24 * 60 * 60 * 1000;
const EVERY_DAYS = 7;
const KEEP = 8;
/** Without automatic backups, ask again after this long */
const REMIND_DAYS = 30;
const FEW_TRANSACTIONS = 10;

/** Belongs to this device, so it isn't part of the backed up data. */
export type BackupStatus = {
  /** Name of the folder for automatic backups */
  folder?: string;
  lastAt?: number;
  failed?: boolean;
  snoozedUntil?: number;
};

const listeners = new Set<() => void>();
let status: BackupStatus = read();

function read(): BackupStatus {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as BackupStatus | null) ?? {};
  } catch {
    return {};
  }
}

function update(change: Partial<BackupStatus>) {
  status = { ...status, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(status));
  } catch {
    // Still right until the app is closed.
  }
  for (const listener of listeners) listener();
}

export function useBackupStatus(): BackupStatus {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status,
  );
}

function stamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

/** Saves one file where the person chooses. Returns false when they cancelled. */
export async function saveBackupFile(): Promise<boolean> {
  const data = await exportFullDatabase();
  const name = `spendit-backup-${stamp(new Date())}.json`;
  const saved = await saveFile(name, JSON.stringify(data, null, 2), 'application/json');
  if (saved && !status.folder) update({ lastAt: Date.now() });
  return saved;
}

async function writeToFolder() {
  const data = await exportFullDatabase();
  // After a reset there is nothing worth keeping, and it would push out a good backup.
  if (data.data.transactions.length === 0) return;
  try {
    await Backup.writeBackup({
      name: `spendit-auto-backup-${stamp(new Date())}.json`,
      content: JSON.stringify(data),
      keep: KEEP,
    });
    update({ lastAt: Date.now(), failed: false });
  } catch (error) {
    console.warn('[backup] failed', error);
    update({ failed: true });
  }
}

let running: Promise<void> | null = null;

/** Writes to the chosen folder. Safe to call twice at once. */
export function backUpNow(): Promise<void> {
  running ??= writeToFolder().finally(() => {
    running = null;
  });
  return running;
}

/** App data can only be read while the app is open, so this runs each time it opens. */
export async function backUpIfDue(now = Date.now()): Promise<void> {
  if (!isAndroid || !status.folder) return;
  if (!status.failed && status.lastAt && now - status.lastAt < EVERY_DAYS * DAY) return;
  await backUpNow();
}

/** Returns false when no folder was chosen. */
export async function chooseBackupFolder(): Promise<boolean> {
  const name = (await Backup.pickFolder())?.name;
  if (!name) return false;
  update({ folder: name, failed: false });
  await backUpNow();
  return true;
}

export async function stopAutoBackup(): Promise<void> {
  await Backup.forgetFolder();
  update({ folder: undefined, failed: false });
}

export function snoozeBackupReminder(days: number) {
  update({ snoozedUntil: Date.now() + days * DAY });
}

/** What to warn about on Home, if anything. */
export function getBackupProblem(
  backup: BackupStatus,
  transactions: Transaction[],
  now = Date.now(),
): 'failed' | 'never' | 'old' | null {
  if (backup.snoozedUntil && now < backup.snoozedUntil) return null;
  if (backup.failed) return 'failed';
  if (backup.folder || transactions.length < FEW_TRANSACTIONS) return null;
  if (!backup.lastAt) return 'never';
  return now - backup.lastAt > REMIND_DAYS * DAY ? 'old' : null;
}

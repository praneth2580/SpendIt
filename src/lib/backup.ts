import { useSyncExternalStore } from 'react';
import { Backup, type BackupFile } from '../plugins/backup';
import type { Transaction } from '../store/types';
import { isAndroid } from './capacitor';
import { exportFullDatabase, isValidBackup, type SpendtBackupV1 } from './db';
import { saveFile } from './saveFile';
import { hashRecord } from './hash';

const KEY = 'spendt:backup';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** A change is backed up within this long, so a lost phone or an uninstall loses little. */
const CHANGED_EVERY_HOURS = 1;
/** A dated copy is added this often, next to the latest file that is replaced each time. */
const DATED_EVERY_HOURS = 20;
/** Dated copies kept, about one per day */
const KEEP = 10;
/** Replaced in place, so a cloud sync app keeps one current copy (BackupPlugin.java) */
export const LATEST_FILE = 'spendit-backup-latest.json';
/** Without automatic backups, ask again after this long */
const REMIND_DAYS = 30;
const FEW_TRANSACTIONS = 10;
/** Shown to the person; BackupPlugin.java writes here when no folder was picked. */
export const DOCUMENTS_FOLDER = 'Documents/SpendIt';

/** Belongs to this device, so it isn't part of the backed up data. */
export type BackupStatus = {
  /** Name of a folder picked for automatic backups, instead of Documents/SpendIt */
  folder?: string;
  /** Automatic backups were turned off */
  autoOff?: boolean;
  /** Any backup, automatic or saved by hand */
  lastAt?: number;
  lastAutoAt?: number;
  /** Last dated copy, written about once a day */
  lastDatedAt?: number;
  /** What the data looked like at the last automatic backup, to skip unchanged ones */
  lastHash?: string;
  failed?: boolean;
  /** Android 9 and older: Documents needs a permission that wasn't given */
  needsPermission?: boolean;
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

/** Automatic backups run on Android unless turned off. */
export function isAutoBackupOn(backup: BackupStatus = status): boolean {
  return isAndroid && !backup.autoOff;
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
  if (saved) update({ lastAt: Date.now() });
  return saved;
}

async function writeAutomatic(force: boolean) {
  const data = await exportFullDatabase();
  // After a reset there is nothing worth keeping, and it would push out a good backup.
  if (data.data.transactions.length === 0) return;
  const hash = hashRecord(data.data);
  const now = Date.now();
  const datedDue = !status.lastDatedAt || now - status.lastDatedAt >= DATED_EVERY_HOURS * HOUR;
  if (!force && !status.failed && hash === status.lastHash && !datedDue) return;

  const content = JSON.stringify(data);
  const write = (file: BackupFile) =>
    status.folder ? Backup.writeBackup(file) : Backup.writeToDocuments(file).then(() => undefined);
  try {
    await write({ name: LATEST_FILE, content, keep: KEEP, latest: true });
    if (datedDue) await write({ name: `spendit-auto-backup-${stamp(new Date(now))}.json`, content, keep: KEEP });
    update({
      lastAt: now,
      lastAutoAt: now,
      lastDatedAt: datedDue ? now : status.lastDatedAt,
      lastHash: hash,
      failed: false,
      needsPermission: false,
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'NEEDS_PERMISSION') {
      update({ needsPermission: true });
      return;
    }
    console.warn('[backup] failed', error);
    update({ failed: true });
  }
}

let running: Promise<void> | null = null;

/** Writes an automatic backup now, even if nothing changed. Safe to call twice at once. */
export function backUpNow(): Promise<void> {
  running ??= writeAutomatic(true).finally(() => {
    running = null;
  });
  return running;
}

/**
 * App data can only be read while the app is open, so this runs when it opens and when it is
 * left. It writes when something changed since the last backup, or once a day regardless.
 */
export async function backUpIfDue(now = Date.now()): Promise<void> {
  if (!isAutoBackupOn() || status.needsPermission || running) return;
  if (!status.failed && status.lastAutoAt && now - status.lastAutoAt < CHANGED_EVERY_HOURS * HOUR) return;
  running = writeAutomatic(false).finally(() => {
    running = null;
  });
  await running;
}

/** Turns automatic backups to Documents/SpendIt on, asking for the permission old phones need. */
export async function turnOnAutoBackup(): Promise<boolean> {
  const { granted } = await Backup.requestDocumentsAccess();
  update({ autoOff: false, needsPermission: !granted, failed: false });
  if (granted) await backUpNow();
  return granted;
}

/** Returns false when no folder was chosen. */
export async function chooseBackupFolder(): Promise<boolean> {
  const name = (await Backup.pickFolder())?.name;
  if (!name) return false;
  update({ folder: name, autoOff: false, failed: false });
  await backUpNow();
  return true;
}

/** Back to Documents/SpendIt instead of a picked folder. */
export async function useDocumentsFolder(): Promise<void> {
  await Backup.forgetFolder();
  update({ folder: undefined, failed: false });
  await backUpNow();
}

export async function stopAutoBackup(): Promise<void> {
  if (status.folder) await Backup.forgetFolder();
  update({ folder: undefined, autoOff: true, failed: false });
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
  if (backup.failed || (isAutoBackupOn(backup) && backup.needsPermission)) return 'failed';
  if (isAutoBackupOn(backup) || transactions.length < FEW_TRANSACTIONS) return null;
  if (!backup.lastAt) return 'never';
  return now - backup.lastAt > REMIND_DAYS * DAY ? 'old' : null;
}

export type PickedBackup = { name: string; backup: SpendtBackupV1 };

/**
 * Asks for a backup file and checks it. Resolves null when cancelled; throws when the file
 * isn't a SpendIt backup. `pickOnWeb` opens the browser's file picker.
 */
export async function pickBackup(pickOnWeb: () => Promise<File | null>): Promise<PickedBackup | null> {
  let name: string;
  let text: string;
  if (isAndroid) {
    const picked = await Backup.pickBackupFile();
    if (picked.content === undefined) return null;
    name = picked.name ?? 'backup.json';
    text = picked.content;
  } else {
    const file = await pickOnWeb();
    if (!file) return null;
    name = file.name;
    text = await file.text();
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('This file isn’t a SpendIt backup.');
  }
  if (!isValidBackup(value)) throw new Error('This file isn’t a SpendIt backup.');
  return { name, backup: value };
}

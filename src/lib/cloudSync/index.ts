import { useSyncExternalStore } from 'react';
import { SyncFile } from '../../plugins/sync-file';
import { store } from '../../store';
import { reloadFromStorage } from '../../store/appSlice';
import { allowLeaving } from '../appLock';
import { isAndroid } from '../capacitor';
import {
  applySyncChanges,
  forgetSyncClock,
  loadSyncClock,
  readSyncRecords,
  saveSyncClock,
} from '../db';
import {
  mergeWithFile,
  parseSyncFile,
  stampAsNewest,
  stampChanges,
  startingDataToDrop,
  type SyncClock,
} from './merge';

const KEY = 'spendt:cloud-sync';

/** Belongs to this phone, so it isn't synced or backed up. */
export type CloudSyncStatus = {
  /** Name of the linked file, e.g. "SpendIt sync.json" */
  fileName?: string;
  lastAt?: number;
  syncing?: boolean;
  /** Android no longer lets SpendIt open the file, e.g. it was deleted or moved */
  accessLost?: boolean;
  error?: string;
};

const listeners = new Set<() => void>();
let status: CloudSyncStatus = read();

function read(): CloudSyncStatus {
  try {
    const saved = (JSON.parse(localStorage.getItem(KEY) ?? '{}') as CloudSyncStatus | null) ?? {};
    return { ...saved, syncing: false };
  } catch {
    return {};
  }
}

function update(change: Partial<CloudSyncStatus>) {
  status = { ...status, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(status));
  } catch {
    // Still right until the app is closed.
  }
  for (const listener of listeners) listener();
}

export function useCloudSyncStatus(): CloudSyncStatus {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status,
  );
}

export function isSyncLinked(): boolean {
  return isAndroid && Boolean(status.fileName);
}

/** "Pixel 7", so the file says which phone wrote it last. */
function phoneName(): string {
  return /Android [\d.]+; ([^;)]+)/.exec(navigator.userAgent)?.[1]?.trim() ?? 'Android phone';
}

async function exchange() {
  const now = Date.now();
  const remote = parseSyncFile((await SyncFile.read()).content);
  let local = await readSyncRecords();
  const saved = (await loadSyncClock()) as SyncClock | undefined;
  const drop = saved ? [] : startingDataToDrop(local, remote);
  if (drop.length > 0) {
    local = { ...local };
    for (const key of drop) delete local[key];
  }
  const out = mergeWithFile(local, stampChanges(local, saved, now), remote, now, phoneName());
  const remove = [...drop, ...out.remove];
  if (Object.keys(out.put).length > 0 || remove.length > 0) {
    await applySyncChanges(out.put, remove);
    await store.dispatch(reloadFromStorage()).unwrap();
  }
  if (out.fileChanged) await SyncFile.write({ content: JSON.stringify(out.file) });
  await saveSyncClock(out.clock);
}

async function run() {
  update({ syncing: true });
  try {
    await exchange();
    update({ syncing: false, lastAt: Date.now(), accessLost: false, error: undefined });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'NO_FILE') {
      update({ syncing: false, fileName: undefined, error: undefined });
      return;
    }
    update({
      syncing: false,
      accessLost: code === 'ACCESS_LOST',
      error:
        code === 'ACCESS_LOST'
          ? 'SpendIt can’t open the sync file any more. Choose it again.'
          : navigator.onLine === false
            ? 'No internet. It will sync when you’re back online.'
            : error instanceof Error
              ? error.message
              : 'Could not sync.',
    });
    throw error;
  }
}

let running: Promise<void> = Promise.resolve();

/** Brings this phone and the sync file up to date with each other. Runs one at a time. */
export function syncNow(): Promise<void> {
  const next = running.then(() => (isSyncLinked() ? run() : undefined));
  running = next.catch((error) => console.warn('[sync] failed', error));
  return next;
}

/**
 * Links a sync file: `create` makes a new one (the first phone), `open` joins an existing one.
 * Resolves false when cancelled.
 */
export async function linkSyncFile(how: 'create' | 'open'): Promise<boolean> {
  // The picker opens another app.
  allowLeaving();
  const { name } = how === 'create' ? await SyncFile.create() : await SyncFile.open();
  if (!name) return false;
  // Like a first sync: both sides are kept, and a phone with nothing yet takes the file.
  await forgetSyncClock();
  update({ fileName: name, accessLost: false, error: undefined });
  try {
    await syncNow();
  } catch (error) {
    if (!status.lastAt) await unlinkSyncFile();
    throw error;
  }
  return true;
}

/** Stops syncing on this phone. The file and the data on the phone both stay. */
export async function unlinkSyncFile(): Promise<void> {
  await SyncFile.forget().catch(() => undefined);
  await forgetSyncClock().catch(() => undefined);
  update({ fileName: undefined, lastAt: undefined, accessLost: false, error: undefined });
}

/**
 * After restoring a backup, the restored data is what the person wants, so the next sync sends it
 * to the other phones instead of the file overwriting it. Pass the clock from before the restore.
 */
export async function markRestored(before: unknown): Promise<void> {
  if (!isSyncLinked()) return;
  await saveSyncClock(stampAsNewest(await readSyncRecords(), before as SyncClock | undefined, Date.now()));
  await syncNow().catch(() => undefined);
}

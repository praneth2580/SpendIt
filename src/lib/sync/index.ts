import { useSyncExternalStore } from 'react';
import { store } from '../../store';
import { reloadFromStorage } from '../../store/appSlice';
import {
  applySyncChanges,
  forgetSyncBase,
  loadSyncBase,
  readSyncRecords,
  saveSyncBase,
} from '../db';
import {
  DriveAuthError,
  downloadSyncFile,
  findSyncFile,
  getVersion,
  uploadSyncFile,
} from './drive';
import {
  forgetAccessToken,
  getAccessToken,
  NeedsSignInError,
  revokeAccess,
} from './googleAuth';
import { hasLocalChanges, hashAll, mergeRecords, type Records } from './merge';

const KEY = 'spendt:sync';
/** Another device saving at the same moment makes us start again, but not forever. */
const TRIES = 3;

/** Belongs to this device, so it isn't synced or backed up. */
export type SyncStatus = {
  connected?: boolean;
  lastAt?: number;
  syncing?: boolean;
  /** Google wants the person to sign in again */
  needsSignIn?: boolean;
  error?: string;
};

const listeners = new Set<() => void>();
let status: SyncStatus = read();

function read(): SyncStatus {
  try {
    const saved = (JSON.parse(localStorage.getItem(KEY) ?? '{}') as SyncStatus | null) ?? {};
    return { ...saved, syncing: false };
  } catch {
    return {};
  }
}

function update(change: Partial<SyncStatus>) {
  status = { ...status, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(status));
  } catch {
    // Still right until the app is closed.
  }
  for (const listener of listeners) listener();
}

export function getSyncStatus(): SyncStatus {
  return status;
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status,
  );
}

async function exchange(token: string) {
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const local = await readSyncRecords();
    const { hashes, overwrite } = await loadSyncBase();
    const file = await findSyncFile(token);
    let remote: Records | null = null;
    if (file && !overwrite) remote = (await downloadSyncFile(token, file.id))?.records ?? null;
    // An emptied copy would delete everything here, so it is filled again instead.
    if (remote && Object.keys(remote).length === 0) remote = null;

    let base = overwrite ? undefined : hashes;
    // A phone with no transactions yet takes everything as it is in sync, without its starting
    // categories and budgets. Treating them as unchanged since a last sync does that.
    if (!base && remote && !Object.keys(local).some((key) => key.startsWith('transactions/'))) {
      base = hashAll(local);
    }

    const result = mergeRecords(local, remote, base);
    if (result.upload) {
      if (file && (await getVersion(token, file.id)) !== file.version) continue;
      await uploadSyncFile(token, result.merged, file?.id);
    }
    if (Object.keys(result.put).length > 0 || result.remove.length > 0) {
      await applySyncChanges(result.put, result.remove);
      await store.dispatch(reloadFromStorage()).unwrap();
    }
    await saveSyncBase(result.base);
    return;
  }
  throw new Error('Another device kept saving at the same time. Try again.');
}

async function run(interactive: boolean, onlyIfChanged: boolean) {
  if (onlyIfChanged) {
    const { hashes, overwrite } = await loadSyncBase();
    if (!overwrite && !hasLocalChanges(await readSyncRecords(), hashes)) return;
  }
  update({ syncing: true });
  try {
    let token = await getAccessToken(interactive);
    try {
      await exchange(token);
    } catch (error) {
      if (!(error instanceof DriveAuthError)) throw error;
      // Usually an old token Google kept; a fresh one fixes it.
      await forgetAccessToken(token);
      token = await getAccessToken(interactive);
      await exchange(token);
    }
    update({ syncing: false, lastAt: Date.now(), needsSignIn: false, error: undefined });
  } catch (error) {
    const needsSignIn = error instanceof NeedsSignInError || error instanceof DriveAuthError;
    update({
      syncing: false,
      needsSignIn,
      error: needsSignIn
        ? 'Sign in to Google again to keep syncing.'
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

/**
 * Brings this device and Google Drive up to date with each other. Runs one at a time.
 * `onlyIfChanged` skips the trip to Drive when nothing changed here.
 * Without `interactive` it never shows Google's sign-in.
 */
export function syncNow(options: { interactive?: boolean; onlyIfChanged?: boolean } = {}) {
  const { interactive = false, onlyIfChanged = false } = options;
  const next = running.then(() =>
    status.connected || interactive ? run(interactive, onlyIfChanged) : undefined,
  );
  running = next.catch((error) => console.warn('[sync] failed', error));
  return next;
}

/** Signs in to Google and syncs for the first time. */
export async function connectSync() {
  // Starts like a first sync: both sides are kept and nothing is deleted or replaced.
  await forgetSyncBase();
  update({ connected: true, error: undefined, needsSignIn: false });
  try {
    await syncNow({ interactive: true });
  } catch (error) {
    if (!status.lastAt) update({ connected: false });
    throw error;
  }
}

/** Stops syncing and takes back the app's access. What is in Drive stays there. */
export async function disconnectSync() {
  const token = await getAccessToken(false).catch(() => undefined);
  if (token) await revokeAccess(token);
  await stopSync();
}

/** Stops syncing on this device, e.g. before its data is cleared. */
export async function stopSync() {
  await forgetSyncBase().catch(() => undefined);
  update({ connected: false, lastAt: undefined, error: undefined, needsSignIn: false });
}

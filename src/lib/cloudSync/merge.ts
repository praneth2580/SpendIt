import { hashRecord } from '../hash';

/** Records by "store/id", like "transactions/3f2a…" or "settings/app". */
export type Records = Record<string, unknown>;

/** What this phone knows about when each record last changed, and what it deleted. */
export type SyncClock = {
  stamps: Record<string, { h: string; at: number }>;
  deleted: Record<string, number>;
};

/** The shared file every phone reads and writes. */
export type SyncFileData = {
  kind: 'spendit-sync';
  version: 1;
  writtenAt: string;
  writtenBy?: string;
  records: Record<string, { at: number; data: unknown }>;
  deleted: Record<string, number>;
};

/** A deletion is remembered this long, so a phone that was away can still learn of it. */
export const KEEP_DELETED_DAYS = 180;
const DAY = 86_400_000;

export function emptyClock(): SyncClock {
  return { stamps: {}, deleted: {} };
}

/**
 * Marks what changed here since the last sync with `now`. Before a phone's first sync its
 * records get 0, so versions already in the file win.
 */
export function stampChanges(local: Records, clock: SyncClock | undefined, now: number): SyncClock {
  const previous = clock ?? emptyClock();
  const stamps: SyncClock['stamps'] = {};
  const deleted = { ...previous.deleted };
  for (const [key, data] of Object.entries(local)) {
    const h = hashRecord(data);
    const old = previous.stamps[key];
    stamps[key] = old && old.h === h ? old : { h, at: clock ? now : 0 };
    delete deleted[key];
  }
  for (const key of Object.keys(previous.stamps)) {
    if (!(key in local)) deleted[key] = now;
  }
  return { stamps, deleted };
}

/** After a restore everything here is newest, and whatever the restore dropped is deleted. */
export function stampAsNewest(local: Records, previous: SyncClock | undefined, now: number): SyncClock {
  const stamps: SyncClock['stamps'] = {};
  const deleted = { ...(previous?.deleted ?? {}) };
  for (const [key, data] of Object.entries(local)) {
    stamps[key] = { h: hashRecord(data), at: now };
    delete deleted[key];
  }
  for (const key of Object.keys(previous?.stamps ?? {})) {
    if (!(key in local)) deleted[key] = now;
  }
  return { stamps, deleted };
}

/** Null for an empty, new file. Throws when it isn't a SpendIt sync file. */
export function parseSyncFile(text: string): SyncFileData | null {
  if (!text.trim()) return null;
  let value: Partial<SyncFileData> | null = null;
  try {
    value = JSON.parse(text) as Partial<SyncFileData>;
  } catch {
    // Reported below.
  }
  if (value?.kind !== 'spendit-sync' || typeof value.records !== 'object' || !value.records) {
    throw new Error('That file isn’t a SpendIt sync file. Choose the file named “SpendIt sync”.');
  }
  return { ...value, deleted: value.deleted ?? {} } as SyncFileData;
}

/**
 * A phone that has only its starting categories and budgets drops whatever the file doesn't
 * have, so joining doesn't add a second set of them to every phone.
 */
export function startingDataToDrop(local: Records, remote: SyncFileData | null): string[] {
  if (!remote || Object.keys(remote.records).length === 0) return [];
  if (Object.keys(local).some((key) => key.startsWith('transactions/'))) return [];
  return Object.keys(local).filter((key) => !(key in remote.records));
}

export type MergeOutcome = {
  /** To save on this phone */
  put: Records;
  /** To delete on this phone */
  remove: string[];
  clock: SyncClock;
  file: SyncFileData;
  /** The file has to be written */
  fileChanged: boolean;
};

/**
 * Takes the newest version of every record from this phone and the file, deletions included.
 * Equal times keep this phone's version, unless the two differ: then the larger fingerprint
 * wins, so every phone settles on the same one.
 */
export function mergeWithFile(
  local: Records,
  clock: SyncClock,
  remote: SyncFileData | null,
  now: number,
  device?: string,
): MergeOutcome {
  const stamps = { ...clock.stamps };
  const deleted = { ...clock.deleted };
  const put: Records = {};
  const remove: string[] = [];
  const keys = new Set([
    ...Object.keys(local),
    ...Object.keys(deleted),
    ...Object.keys(remote?.records ?? {}),
    ...Object.keys(remote?.deleted ?? {}),
  ]);

  for (const key of keys) {
    const here = key in local;
    const localAt = here ? stamps[key]!.at : (deleted[key] ?? -1);
    const record = remote?.records[key];
    const gone = remote?.deleted[key];
    const remoteGone = gone !== undefined && (record === undefined || gone >= record.at);
    const remoteAt = remoteGone ? gone! : (record?.at ?? -1);
    if (remoteAt < 0) continue;

    let takeRemote = remoteAt > localAt;
    if (remoteAt === localAt && here && !remoteGone && record) {
      const theirs = hashRecord(record.data);
      takeRemote = theirs !== stamps[key]!.h && theirs > stamps[key]!.h;
    }
    if (!takeRemote) continue;

    if (remoteGone) {
      if (here) remove.push(key);
      delete stamps[key];
      deleted[key] = remoteAt;
    } else {
      const h = hashRecord(record!.data);
      if (!here || stamps[key]!.h !== h) put[key] = record!.data;
      stamps[key] = { h, at: remoteAt };
      delete deleted[key];
    }
  }

  const oldest = now - KEEP_DELETED_DAYS * DAY;
  for (const [key, at] of Object.entries(deleted)) if (at < oldest) delete deleted[key];

  const records: SyncFileData['records'] = {};
  for (const [key, stamp] of Object.entries(stamps)) {
    records[key] = { at: stamp.at, data: key in put ? put[key] : local[key] };
  }
  const file: SyncFileData = {
    kind: 'spendit-sync',
    version: 1,
    writtenAt: new Date(now).toISOString(),
    writtenBy: device,
    records,
    deleted,
  };
  const fileChanged =
    !remote ||
    hashRecord({ r: remote.records, d: remote.deleted }) !== hashRecord({ r: records, d: deleted });
  return { put, remove, clock: { stamps, deleted }, file, fileChanged };
}

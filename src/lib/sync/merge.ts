/** Records by "store/id", like "transactions/3f2a…" or "settings/app". */
export type Records = Record<string, unknown>;

/** Same text for the same content, whatever order its fields are in. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** Short fingerprint of a record (cyrb53), to notice changes without keeping copies. */
export function hashRecord(value: unknown): string {
  const text = stableJson(value);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export function hashAll(records: Records): Record<string, string> {
  return Object.fromEntries(Object.entries(records).map(([key, value]) => [key, hashRecord(value)]));
}

export type MergeResult = {
  merged: Records;
  /** What this device has to save */
  put: Records;
  /** What this device has to delete */
  remove: string[];
  /** The copy in sync is out of date */
  upload: boolean;
  /** Fingerprints to compare with next time */
  base: Record<string, string>;
};

/**
 * Brings this device's records and the synced copy together.
 * `base` is how things were after the last sync, so a record missing on one side was deleted
 * there, and a record that differs from it was changed there.
 * Without a base (first sync on this device) nothing is deleted and the synced copy wins,
 * so a new phone's starting categories and settings don't replace the real ones.
 * When both sides changed one record, this device wins, except that an edit beats a deletion.
 */
export function mergeRecords(
  local: Records,
  remote: Records | null,
  base: Record<string, string> | undefined,
): MergeResult {
  if (remote === null) {
    return { merged: local, put: {}, remove: [], upload: true, base: hashAll(local) };
  }

  const merged: Records = {};
  const put: Records = {};
  const remove: string[] = [];
  let upload = false;
  const keys = new Set([...Object.keys(local), ...Object.keys(remote), ...Object.keys(base ?? {})]);

  for (const key of keys) {
    const mine = local[key];
    const theirs = remote[key];
    const mineHash = mine === undefined ? undefined : hashRecord(mine);
    const theirsHash = theirs === undefined ? undefined : hashRecord(theirs);

    let winner: unknown;
    if (mineHash === theirsHash) {
      winner = mine;
    } else if (!base) {
      winner = theirs ?? mine;
    } else {
      const was = base[key];
      const changedHere = mineHash !== was;
      const changedThere = theirsHash !== was;
      if (changedHere && !changedThere) winner = mine;
      else if (changedThere && !changedHere) winner = theirs;
      else winner = mine ?? theirs;
    }

    if (winner !== undefined) merged[key] = winner;
    if (winner !== mine) {
      if (winner === undefined) remove.push(key);
      else put[key] = winner;
    }
    if (winner !== theirs && (winner === undefined || hashRecord(winner) !== theirsHash)) {
      upload = true;
    }
  }

  return { merged, put, remove, upload, base: hashAll(merged) };
}

/** Any record added, changed or deleted on this device since the last sync. */
export function hasLocalChanges(local: Records, base: Record<string, string> | undefined): boolean {
  if (!base) return true;
  const keys = Object.keys(local);
  if (keys.length !== Object.keys(base).length) return true;
  return keys.some((key) => base[key] !== hashRecord(local[key]));
}

import { describe, expect, it } from 'vitest';
import {
  mergeWithFile,
  parseSyncFile,
  stampAsNewest,
  stampChanges,
  startingDataToDrop,
  type Records,
  type SyncFileData,
} from './merge';

const tx = (id: string, amount: number) => ({ id, merchant: 'Shop', amount });
const DAY = 86_400_000;

/** One phone: its records and clock, syncing through `file`. */
function phone(initial: Records) {
  let records = { ...initial };
  let clock = stampChanges(records, undefined, 0);
  let synced = false;
  return {
    get records() {
      return records;
    },
    set(next: Records) {
      records = next;
    },
    sync(file: SyncFileData | null, now: number): SyncFileData {
      clock = synced ? stampChanges(records, clock, now) : stampChanges(records, undefined, now);
      synced = true;
      const out = mergeWithFile(records, clock, file, now, 'p');
      const next = { ...records, ...out.put };
      for (const key of out.remove) delete next[key];
      records = next;
      clock = out.clock;
      return out.file;
    },
  };
}

describe('stampChanges', () => {
  it('gives records 0 before the first sync, then the time they changed', () => {
    const first = stampChanges({ 'transactions/1': tx('1', 5) }, undefined, 100);
    expect(first.stamps['transactions/1']!.at).toBe(0);
    const same = stampChanges({ 'transactions/1': tx('1', 5) }, first, 200);
    expect(same.stamps['transactions/1']!.at).toBe(0);
    const edited = stampChanges({ 'transactions/1': tx('1', 6) }, first, 300);
    expect(edited.stamps['transactions/1']!.at).toBe(300);
    const gone = stampChanges({}, edited, 400);
    expect(gone).toEqual({ stamps: {}, deleted: { 'transactions/1': 400 } });
  });
});

describe('mergeWithFile', () => {
  it('fills a new file with everything', () => {
    const out = mergeWithFile({ 'transactions/1': tx('1', 5) }, stampChanges({ 'transactions/1': tx('1', 5) }, undefined, 0), null, 10);
    expect(out.fileChanged).toBe(true);
    expect(out.file.records['transactions/1']!.data).toEqual(tx('1', 5));
  });

  it('brings changes across in both directions', () => {
    const a = phone({ 'transactions/1': tx('1', 5) });
    const b = phone({});
    let file = a.sync(null, 10);
    file = b.sync(file, 20);
    expect(b.records['transactions/1']).toEqual(tx('1', 5));

    b.set({ ...b.records, 'transactions/2': tx('2', 7) });
    a.set({ 'transactions/1': tx('1', 50) });
    file = b.sync(file, 30);
    file = a.sync(file, 40);
    expect(a.records).toEqual({ 'transactions/1': tx('1', 50), 'transactions/2': tx('2', 7) });
    b.sync(file, 50);
    expect(b.records).toEqual(a.records);
  });

  it('spreads deletions, and an older copy can’t bring a record back', () => {
    const a = phone({ 'transactions/1': tx('1', 5) });
    const b = phone({});
    let file = a.sync(null, 10);
    file = b.sync(file, 20);
    const old = file;

    a.set({});
    file = a.sync(file, 30);
    expect(file.deleted['transactions/1']).toBe(30);
    b.sync(file, 40);
    expect(b.records).toEqual({});

    // The older file turns up again, e.g. a cloud app restored it.
    const merged = mergeWithFile({}, stampChanges({}, undefined, 0), old, 50);
    expect(merged.put).toEqual({ 'transactions/1': tx('1', 5) });
    const b2 = mergeWithFile(b.records, stampChanges(b.records, { stamps: {}, deleted: { 'transactions/1': 40 } }, 50), old, 50);
    expect(b2.put).toEqual({});
  });

  it('keeps the newer of two edits', () => {
    const a = phone({ 'transactions/1': tx('1', 5) });
    const b = phone({});
    let file = a.sync(null, 10);
    file = b.sync(file, 20);
    a.set({ 'transactions/1': tx('1', 6) });
    b.set({ 'transactions/1': tx('1', 7) });
    file = a.sync(file, 30);
    file = b.sync(file, 40);
    a.sync(file, 50);
    expect(a.records['transactions/1']).toEqual(tx('1', 7));
    expect(b.records['transactions/1']).toEqual(tx('1', 7));
  });

  it('keeps an edit made after a deletion elsewhere', () => {
    const a = phone({ 'transactions/1': tx('1', 5) });
    const b = phone({});
    let file = a.sync(null, 10);
    file = b.sync(file, 20);
    a.set({});
    file = a.sync(file, 30);
    b.set({ 'transactions/1': tx('1', 9) });
    file = b.sync(file, 40);
    a.sync(file, 50);
    expect(a.records['transactions/1']).toEqual(tx('1', 9));
  });

  it('lets two phones syncing for the first time settle on one version', () => {
    const a = phone({ 'settings/app': { currency: 'INR' } });
    const b = phone({ 'settings/app': { currency: 'USD' } });
    let file = a.sync(null, 10);
    file = b.sync(file, 20);
    file = a.sync(file, 30);
    b.sync(file, 40);
    expect(a.records['settings/app']).toEqual(b.records['settings/app']);
  });

  it('forgets deletions after half a year', () => {
    const now = 400 * DAY;
    const out = mergeWithFile({}, { stamps: {}, deleted: { old: DAY, recent: now - DAY } }, null, now);
    expect(out.file.deleted).toEqual({ recent: now - DAY });
  });

  it('doesn’t rewrite a file that is up to date', () => {
    const a = phone({ 'transactions/1': tx('1', 5) });
    const file = a.sync(null, 10);
    const local = a.records;
    const out = mergeWithFile(local, stampChanges(local, stampChanges(local, undefined, 0), 20), file, 20);
    expect(out.fileChanged).toBe(false);
  });
});

describe('joining and restoring', () => {
  const file: SyncFileData = {
    kind: 'spendit-sync',
    version: 1,
    writtenAt: '',
    records: { 'categories/food': { at: 5, data: { name: 'Meals' } }, 'budgets/old': { at: 5, data: {} } },
    deleted: {},
  };

  it('drops a new phone’s starting data the file doesn’t have', () => {
    expect(startingDataToDrop({ 'categories/food': {}, 'budgets/new': {} }, file)).toEqual(['budgets/new']);
    expect(startingDataToDrop({ 'budgets/new': {}, 'transactions/1': {} }, file)).toEqual([]);
    expect(startingDataToDrop({ 'budgets/new': {} }, null)).toEqual([]);
  });

  it('makes restored data the newest, and deletes what the restore dropped', () => {
    const before = stampChanges({ a: 1, b: 2 }, undefined, 0);
    const after = stampAsNewest({ a: 1, c: 3 }, before, 100);
    expect(after.stamps.a!.at).toBe(100);
    expect(after.stamps.c!.at).toBe(100);
    expect(after.deleted).toEqual({ b: 100 });
  });

  it('reads files', () => {
    expect(parseSyncFile('')).toBeNull();
    expect(parseSyncFile(JSON.stringify(file))?.records).toEqual(file.records);
    expect(() => parseSyncFile('{"schemaVersion":1}')).toThrow(/isn’t a SpendIt sync file/);
  });
});

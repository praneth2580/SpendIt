import { describe, expect, it } from 'vitest';
import { hasLocalChanges, hashAll, hashRecord, mergeRecords } from './merge';

const tx = (id: string, amount: number) => ({ id, merchant: 'Shop', amount });

describe('hashRecord', () => {
  it('ignores field order and missing fields', () => {
    expect(hashRecord({ a: 1, b: { c: 2, d: 3 } })).toBe(hashRecord({ b: { d: 3, c: 2 }, a: 1 }));
    expect(hashRecord({ a: 1, b: undefined })).toBe(hashRecord({ a: 1 }));
  });

  it('notices a changed value', () => {
    expect(hashRecord(tx('1', 5))).not.toBe(hashRecord(tx('1', 6)));
  });
});

describe('mergeRecords', () => {
  it('uploads everything when there is nothing in sync yet', () => {
    const local = { 'transactions/1': tx('1', 5) };
    const result = mergeRecords(local, null, undefined);
    expect(result).toMatchObject({ merged: local, put: {}, remove: [], upload: true });
    expect(result.base).toEqual(hashAll(local));
  });

  it('does nothing when both sides match', () => {
    const records = { 'transactions/1': tx('1', 5) };
    const result = mergeRecords(records, { ...records }, hashAll(records));
    expect(result).toMatchObject({ put: {}, remove: [], upload: false });
  });

  it('takes changes from both sides', () => {
    const base = { 'transactions/1': tx('1', 5), 'transactions/2': tx('2', 7) };
    const local = { ...base, 'transactions/1': tx('1', 50), 'transactions/3': tx('3', 1) };
    const remote = { ...base, 'transactions/2': tx('2', 70), 'transactions/4': tx('4', 2) };
    const result = mergeRecords(local, remote, hashAll(base));
    expect(result.merged).toEqual({
      'transactions/1': tx('1', 50),
      'transactions/2': tx('2', 70),
      'transactions/3': tx('3', 1),
      'transactions/4': tx('4', 2),
    });
    expect(result.put).toEqual({ 'transactions/2': tx('2', 70), 'transactions/4': tx('4', 2) });
    expect(result.remove).toEqual([]);
    expect(result.upload).toBe(true);
  });

  it('removes what another device deleted', () => {
    const base = { 'transactions/1': tx('1', 5), 'transactions/2': tx('2', 7) };
    const remote = { 'transactions/2': tx('2', 7) };
    const result = mergeRecords({ ...base }, remote, hashAll(base));
    expect(result.remove).toEqual(['transactions/1']);
    expect(result.upload).toBe(false);
  });

  it('sends a deletion made here', () => {
    const base = { 'transactions/1': tx('1', 5), 'transactions/2': tx('2', 7) };
    const local = { 'transactions/2': tx('2', 7) };
    const result = mergeRecords(local, { ...base }, hashAll(base));
    expect(result.merged).toEqual(local);
    expect(result.remove).toEqual([]);
    expect(result.upload).toBe(true);
  });

  it('lets this device win when both changed one record', () => {
    const base = { 'transactions/1': tx('1', 5) };
    const result = mergeRecords(
      { 'transactions/1': tx('1', 6) },
      { 'transactions/1': tx('1', 7) },
      hashAll(base),
    );
    expect(result.merged['transactions/1']).toEqual(tx('1', 6));
    expect(result.upload).toBe(true);
  });

  it('keeps an edit over a deletion on the other side', () => {
    const base = { 'transactions/1': tx('1', 5) };
    const editedThere = mergeRecords({}, { 'transactions/1': tx('1', 9) }, hashAll(base));
    expect(editedThere.put).toEqual({ 'transactions/1': tx('1', 9) });
    const editedHere = mergeRecords({ 'transactions/1': tx('1', 9) }, {}, hashAll(base));
    expect(editedHere.merged).toEqual({ 'transactions/1': tx('1', 9) });
    expect(editedHere.upload).toBe(true);
  });

  it('on a first sync keeps both sides, the synced copy winning, and deletes nothing', () => {
    const local = { 'settings/app': { currency: 'USD' }, 'transactions/1': tx('1', 5) };
    const remote = { 'settings/app': { currency: 'INR' }, 'transactions/2': tx('2', 7) };
    const result = mergeRecords(local, remote, undefined);
    expect(result.merged).toEqual({
      'settings/app': { currency: 'INR' },
      'transactions/1': tx('1', 5),
      'transactions/2': tx('2', 7),
    });
    expect(result.remove).toEqual([]);
    expect(result.upload).toBe(true);
  });

  it('replaces a new phone’s starting data when given its own records as the base', () => {
    const local = { 'budgets/new-uuid': { id: 'new-uuid' }, 'categories/food': { name: 'Food' } };
    const remote = { 'budgets/old-uuid': { id: 'old-uuid' }, 'categories/food': { name: 'Meals' } };
    const result = mergeRecords(local, remote, hashAll(local));
    expect(result.merged).toEqual(remote);
    expect(result.remove).toEqual(['budgets/new-uuid']);
    expect(result.upload).toBe(false);
  });
});

describe('hasLocalChanges', () => {
  const records = { 'transactions/1': tx('1', 5) };

  it('is false right after a sync', () => {
    expect(hasLocalChanges(records, hashAll(records))).toBe(false);
  });

  it('notices additions, edits and deletions', () => {
    const base = hashAll(records);
    expect(hasLocalChanges({ ...records, 'transactions/2': tx('2', 1) }, base)).toBe(true);
    expect(hasLocalChanges({ 'transactions/1': tx('1', 6) }, base)).toBe(true);
    expect(hasLocalChanges({}, base)).toBe(true);
  });

  it('is true before the first sync', () => {
    expect(hasLocalChanges(records, undefined)).toBe(true);
  });
});

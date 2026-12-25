import { describe, expect, it } from 'vitest';
import type { Transaction } from '../store/types';
import { addTags, normalizeTag, summarizeTags, takeTags } from './tags';

const tx = (id: string, amount: number, tags: string[], createdAt: string): Transaction => ({
  id,
  merchant: 'Shop',
  amount,
  createdAt,
  icon: 'payments',
  iconColor: 'white',
  type: amount < 0 ? 'expense' : 'income',
  tags,
});

describe('tags', () => {
  it('normalizes what was typed', () => {
    expect(normalizeTag('#Goa Trip')).toBe('goa-trip');
    expect(normalizeTag('  ##office! ')).toBe('office');
    expect(normalizeTag('#')).toBe('');
  });

  it('adds tags once each', () => {
    expect(addTags(['goa'], 'Goa', '#friends', '')).toEqual(['goa', 'friends']);
  });

  it('takes tags out of a name', () => {
    expect(takeTags('Dinner #goa #Friends')).toEqual({ text: 'Dinner', tags: ['goa', 'friends'] });
    expect(takeTags('Item #2')).toEqual({ text: 'Item', tags: ['2'] });
    expect(takeTags('No tags here')).toEqual({ text: 'No tags here', tags: [] });
  });

  it('totals the spending on each tag, most recent first', () => {
    const summary = summarizeTags([
      tx('1', -500, ['goa'], '2026-12-01T10:00:00.000Z'),
      tx('2', -300, ['goa', 'food'], '2026-12-03T10:00:00.000Z'),
      tx('3', 1000, ['goa'], '2026-12-02T10:00:00.000Z'),
    ]);
    expect(summary.map((s) => s.tag)).toEqual(['goa', 'food']);
    expect(summary[0]).toMatchObject({ count: 3, spent: 800 });
  });
});

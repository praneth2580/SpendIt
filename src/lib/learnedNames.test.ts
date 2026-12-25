import { describe, expect, it } from 'vitest';
import type { Category, Transaction } from '../store/types';
import { getLearnedCategories, getTopCategories } from './learnedNames';

const category = (id: string, name: string): Category => ({
  id,
  name,
  spent: 0,
  budget: 0,
  budgetEnabled: false,
  icon: 'sell',
  color: 'primary',
});

const categories = [category('food', 'Food'), category('travel', 'Travel'), category('rent', 'Rent')];

const tx = (overrides: Partial<Transaction>): Transaction => ({
  id: overrides.id ?? Math.random().toString(),
  merchant: 'Shop',
  createdAt: '2026-12-20T10:00:00.000Z',
  amount: -100,
  icon: 'sell',
  iconColor: 'white',
  type: 'expense',
  ...overrides,
});

describe('getLearnedCategories', () => {
  it('takes the category of the latest correction for each bank name', () => {
    const learned = getLearnedCategories(
      [
        tx({ smsName: 'SWIGGY', categoryId: 'travel', correctedAt: '2026-12-01T00:00:00Z' }),
        tx({ smsName: 'swiggy ', categoryId: 'food', correctedAt: '2026-12-05T00:00:00Z' }),
        tx({ smsName: 'UBER', categoryId: 'travel', correctedAt: '2026-12-02T00:00:00Z' }),
      ],
      categories,
    );
    expect(learned).toEqual({
      swiggy: { id: 'food', name: 'Food' },
      uber: { id: 'travel', name: 'Travel' },
    });
  });

  it('skips payments that were never corrected, income, and deleted categories', () => {
    const learned = getLearnedCategories(
      [
        tx({ smsName: 'SHOP', categoryId: 'food' }),
        tx({ smsName: 'BOSS', type: 'income', amount: 100, correctedAt: '2026-12-01T00:00:00Z' }),
        tx({ smsName: 'GONE', categoryId: 'old', correctedAt: '2026-12-01T00:00:00Z' }),
      ],
      categories,
    );
    expect(learned).toEqual({});
  });
});

describe('getTopCategories', () => {
  const now = new Date('2026-12-25T12:00:00Z');

  it('orders by use in the last 90 days', () => {
    const top = getTopCategories(
      [
        tx({ categoryId: 'rent' }),
        tx({ categoryId: 'rent' }),
        tx({ categoryId: 'travel' }),
        tx({ categoryId: 'food', createdAt: '2026-01-01T00:00:00Z' }),
        tx({ categoryId: 'food', createdAt: '2026-01-02T00:00:00Z' }),
      ],
      categories,
      2,
      now,
    );
    expect(top.map((c) => c.id)).toEqual(['rent', 'travel']);
  });

  it('falls back to the first categories', () => {
    expect(getTopCategories([], categories, 2, now).map((c) => c.id)).toEqual(['food', 'travel']);
  });
});

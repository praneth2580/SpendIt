import { describe, expect, it } from 'vitest';
import type { AppSettings, Category, RecurringRule, Transaction } from '../store/types';
import { findCategorySurges, findUnusualSpends, getForecast, unusualKey } from './insights';

let n = 0;
const tx = (date: Date, amount: number, changes: Partial<Transaction> = {}): Transaction => ({
  id: `t${++n}`,
  merchant: 'Shop',
  amount,
  createdAt: date.toISOString(),
  icon: 'payments',
  iconColor: 'white',
  type: 'expense',
  categoryId: 'food',
  ...changes,
});

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
const categories = [
  { id: 'food', name: 'Food' },
  { id: 'shopping', name: 'Shopping' },
] as Category[];
const settings = { currency: 'INR' } as AppSettings;

describe('getForecast', () => {
  it('adds the usual daily spending and the bills still due', () => {
    // 3,000 in each of the last three months: about 100 a day.
    const history = [9, 10, 11].map((m) => tx(at(2026, m, 15), -3000));
    const rent: RecurringRule = {
      id: 'rent',
      name: 'Rent',
      amount: 10_000,
      type: 'expense',
      cadence: 'monthly',
      interval: 1,
      startDate: '2026-01-28',
      nextRunAt: at(2026, 12, 28).toISOString(),
      active: true,
    };
    const forecast = getForecast(
      { transactions: [...history, tx(at(2026, 12, 5), -2000)], recurringRules: [rent], settings },
      at(2026, 12, 10),
    );
    expect(forecast.basedOnHistory).toBe(true);
    expect(forecast.daysLeft).toBe(21);
    expect(forecast.bills).toBe(10_000);
    expect(forecast.perDay).toBeCloseTo(100, 0);
    expect(forecast.total).toBeCloseTo(2000 + 10_000 + forecast.perDay * 21, 0);
  });

  it('uses this month’s pace without history, leaving out recurring payments', () => {
    const forecast = getForecast(
      {
        transactions: [tx(at(2026, 12, 2), -1000), tx(at(2026, 12, 3), -5000, { recurringRuleId: 'r' })],
        recurringRules: [],
        settings,
      },
      at(2026, 12, 10),
    );
    expect(forecast.perDay).toBe(100);
    expect(forecast.spent).toBe(6000);
  });
});

describe('findCategorySurges', () => {
  it('finds a category well above usual by this day', () => {
    const history = [9, 10, 11].flatMap((m) => [
      tx(at(2026, m, 5), -1000),
      tx(at(2026, m, 6), -500, { categoryId: 'shopping' }),
      tx(at(2026, m, 25), -5000),
    ]);
    const surges = findCategorySurges(
      [...history, tx(at(2026, 12, 4), -3000), tx(at(2026, 12, 6), -550, { categoryId: 'shopping' })],
      categories,
      at(2026, 12, 10),
    );
    expect(surges.map((s) => [s.category.id, s.soFar, s.usual])).toEqual([['food', 3000, 1000]]);
  });

  it('needs earlier months to compare with', () => {
    expect(findCategorySurges([tx(at(2026, 12, 4), -3000)], categories, at(2026, 12, 10))).toEqual([]);
  });
});

describe('findUnusualSpends', () => {
  const usual = [1, 2, 3, 4, 5, 6].map((d) => tx(at(2026, 11, d), -400 - d * 10));

  it('points out a payment far above the usual for its category', () => {
    const big = tx(at(2026, 12, 8), -2500);
    const found = findUnusualSpends([...usual, big, tx(at(2026, 12, 9), -450)], categories, at(2026, 12, 10));
    expect(found.map((f) => [f.tx.id, f.amount, f.usual])).toEqual([[big.id, 2500, 435]]);
  });

  it('leaves out hidden ones and categories without enough history', () => {
    const big = tx(at(2026, 12, 8), -2500);
    expect(findUnusualSpends([...usual, big], categories, at(2026, 12, 10), [unusualKey(big)])).toEqual([]);
    expect(findUnusualSpends([...usual.slice(0, 3), big], categories, at(2026, 12, 10))).toEqual([]);
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import type { Account, Category, Transaction } from '../store/types';
import { setMonthStartDay } from './month';
import {
  getMerchantTotals,
  getMonthReport,
  getMonthlyTrend,
  getNetWorthHistory,
  getSpendingPattern,
  getYearReview,
} from './reports';

let n = 0;
const tx = (date: Date, amount: number, changes: Partial<Transaction> = {}): Transaction => ({
  id: `t${++n}`,
  merchant: 'Shop',
  amount,
  createdAt: date.toISOString(),
  icon: 'payments',
  iconColor: 'white',
  type: amount < 0 ? 'expense' : 'income',
  categoryId: amount < 0 ? 'food' : undefined,
  accountId: 'a1',
  ...changes,
});

const categories = [
  { id: 'food', name: 'Food', icon: 'restaurant' },
  { id: 'travel', name: 'Travel', icon: 'flight' },
] as Category[];

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);

afterEach(() => setMonthStartDay(1));

describe('getMonthReport', () => {
  const transactions = [
    tx(at(2026, 12, 2), 50_000, { merchant: 'Salary' }),
    tx(at(2026, 12, 3), -1000, { merchant: 'Swiggy' }),
    tx(at(2026, 12, 5), -3000, { merchant: 'Indigo', categoryId: 'travel' }),
    tx(at(2026, 12, 5), -500, { merchant: 'swiggy ' }),
    tx(at(2026, 11, 10), -2000, { merchant: 'Swiggy' }),
    tx(at(2026, 10, 10), -1000, { merchant: 'Zomato' }),
  ];
  const report = getMonthReport({ transactions, categories, budgets: [] }, at(2026, 12, 1), at(2026, 12, 10));

  it('adds up the month so far', () => {
    expect(report).toMatchObject({ current: true, income: 50_000, spent: 4500, saved: 45_500, days: 10, count: 3 });
    expect(report.savingsRate).toBeCloseTo(0.91);
    expect(report.previous.spent).toBe(2000);
    expect(report.usualSpent).toBe(1000);
  });

  it('compares a running month with the same days of earlier months', () => {
    expect(report.compare).toEqual({ previous: 2000, usual: 1000 });
    const early = getMonthReport({ transactions, categories, budgets: [] }, at(2026, 12, 1), at(2026, 12, 5));
    expect(early.compare.previous).toBe(0);
  });

  it('compares each category with last month and the usual', () => {
    expect(report.categories.map((r) => [r.category.id, r.spent, r.previous, r.usual])).toEqual([
      ['travel', 3000, 0, 0],
      ['food', 1500, 2000, 1000],
    ]);
  });

  it('puts the same merchant together and finds new ones', () => {
    expect(report.merchants.map((m) => [m.name, m.spent, m.count])).toEqual([
      ['Indigo', 3000, 1],
      ['swiggy', 1500, 2],
    ]);
    expect(report.newMerchants.map((m) => m.name)).toEqual(['Indigo']);
  });

  it('counts days without spending and the busiest weekday', () => {
    expect(report.noSpendDays).toBe(8);
    // 5 December 2026 is a Saturday.
    expect(report.busiestWeekday).toBe(5);
    expect(report.biggest[0]!.amount).toBe(3000);
  });

  it('follows a payday month', () => {
    setMonthStartDay(25);
    const payday = getMonthReport({ transactions, categories, budgets: [] }, at(2026, 12, 3), at(2026, 12, 10));
    expect(payday.start).toEqual(new Date(2026, 10, 25));
    expect(payday.spent).toBe(4500);
  });
});

describe('getMerchantTotals', () => {
  it('leaves out placeholder and category names', () => {
    const totals = getMerchantTotals(
      [tx(at(2026, 12, 1), -100, { merchant: 'Expense' }), tx(at(2026, 12, 1), -100, { merchant: 'Food' })],
      at(2026, 12, 1, 0),
      at(2027, 1, 1, 0),
      categories,
    );
    expect(totals).toEqual([]);
  });
});

describe('trends', () => {
  it('lists months oldest first', () => {
    const trend = getMonthlyTrend([tx(at(2026, 11, 3), -700), tx(at(2026, 12, 3), 900)], 3, at(2026, 12, 10));
    expect(trend.map((m) => [m.start.getMonth(), m.spent, m.income])).toEqual([
      [9, 0, 0],
      [10, 700, 0],
      [11, 0, 900],
    ]);
  });

  it('works out net worth at the end of each month', () => {
    const account = { id: 'a1', startingBalance: 1000, balance: 0 } as Account;
    const history = getNetWorthHistory([account], [tx(at(2026, 11, 3), -300), tx(at(2026, 12, 3), 500)], 2, at(2026, 12, 10));
    expect(history.map((p) => p.value)).toEqual([700, 1200]);
  });

  it('finds when money is spent, leaving out recurring payments', () => {
    const pattern = getSpendingPattern(
      [tx(at(2026, 12, 5, 20), -700), tx(at(2026, 12, 6, 1), -300), tx(at(2026, 12, 7, 9), -999, { recurringRuleId: 'r' })],
      7,
      at(2026, 12, 10, 23),
    );
    expect(pattern.total).toBe(1000);
    expect(pattern.partsOfDay).toEqual([0, 0, 700, 300]);
    // Saturday 5 December, once in these 7 days.
    expect(pattern.weekdays[5]).toBe(700);
  });
});

describe('getYearReview', () => {
  it('sums the calendar year and compares categories with the year before', () => {
    const review = getYearReview(
      {
        transactions: [
          tx(at(2026, 3, 1), -5000, { merchant: 'Rent' }),
          tx(at(2026, 3, 9), -1000),
          tx(at(2026, 7, 1), -2000),
          tx(at(2026, 1, 1), 20_000),
          tx(at(2025, 6, 1), -4000),
        ],
        categories,
      },
      2026,
      at(2026, 12, 31),
    );
    expect(review).toMatchObject({ spent: 8000, income: 20_000, saved: 12_000, count: 3, topMonth: 2 });
    expect(review.biggest?.amount).toBe(5000);
    expect(review.categories[0]).toMatchObject({ spent: 8000, previous: 4000 });
    expect(review.days).toBe(365);
    expect(review.noSpendDays).toBe(362);
  });
});

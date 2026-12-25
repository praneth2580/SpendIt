import { describe, expect, it } from 'vitest';
import type { AppSettings, RecurringRule, Transaction } from '../store/types';
import {
  amountWithinTolerance,
  computeNextRunAt,
  findRuleForPayment,
  matchWindowDays,
  processRecurringRules,
} from './recurring';

const settings = (extra: Partial<AppSettings> = {}): AppSettings => ({
  currency: 'INR',
  theme: 'dark',
  monthlyBudget: 0,
  startingNetWorth: 0,
  netWorthChangePercent: 0,
  smsAutoImport: false,
  smsImportMode: 'confirm',
  recurringApplyMode: 'smart',
  ...extra,
});

const rent = (extra: Partial<RecurringRule> = {}): RecurringRule => ({
  id: 'rent',
  name: 'Rent',
  amount: 1000,
  type: 'expense',
  categoryId: 'home',
  accountId: 'bank',
  cadence: 'monthly',
  interval: 1,
  startDate: '2026-01-31',
  nextRunAt: new Date(2026, 0, 31, 9).toISOString(),
  dayOfMonth: 31,
  active: true,
  ...extra,
});

const paid = (id: string, date: Date, amount = 1000, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  merchant: 'Landlord',
  createdAt: date.toISOString(),
  amount: -amount,
  icon: 'payments',
  iconColor: 'white',
  type: 'expense',
  accountId: 'bank',
  ...extra,
});

const dates = (txs: Transaction[]) =>
  txs.map((t) => new Date(t.createdAt)).sort((a, b) => a.getTime() - b.getTime());

describe('computeNextRunAt', () => {
  it('keeps the 31st through short months', () => {
    const rule = rent();
    const feb = computeNextRunAt(rule, new Date(2026, 0, 31, 9));
    expect(feb).toEqual(new Date(2026, 1, 28, 9));
    expect(computeNextRunAt(rule, feb)).toEqual(new Date(2026, 2, 31, 9));
    expect(computeNextRunAt(rule, new Date(2026, 2, 31, 9))).toEqual(new Date(2026, 3, 30, 9));
  });

  it('uses the 29th of February in a leap year', () => {
    expect(computeNextRunAt(rent(), new Date(2028, 0, 31, 9))).toEqual(new Date(2028, 1, 29, 9));
  });

  it('skips months for longer intervals', () => {
    const quarterly = rent({ interval: 3, dayOfMonth: 30 });
    expect(computeNextRunAt(quarterly, new Date(2026, 10, 30))).toEqual(new Date(2027, 1, 28));
  });

  it('crosses the year', () => {
    expect(computeNextRunAt(rent({ dayOfMonth: 15 }), new Date(2026, 11, 15))).toEqual(
      new Date(2027, 0, 15),
    );
  });

  it('adds days and weeks', () => {
    const from = new Date(2026, 1, 27, 8);
    expect(computeNextRunAt(rent({ cadence: 'daily', interval: 2 }), from)).toEqual(
      new Date(2026, 2, 1, 8),
    );
    expect(computeNextRunAt(rent({ cadence: 'weekly', interval: 2 }), from)).toEqual(
      new Date(2026, 2, 13, 8),
    );
  });

  it('treats an interval below 1 as 1', () => {
    expect(computeNextRunAt(rent({ cadence: 'daily', interval: 0 }), new Date(2026, 0, 1))).toEqual(
      new Date(2026, 0, 2),
    );
  });
});

describe('amountWithinTolerance', () => {
  it('allows the percentage either way', () => {
    expect(amountWithinTolerance(1000, 1050, 5)).toBe(true);
    expect(amountWithinTolerance(1000, 950, 5)).toBe(true);
    expect(amountWithinTolerance(1000, 1051, 5)).toBe(false);
  });

  it('allows at least 1 for small amounts', () => {
    expect(amountWithinTolerance(10, 11, 5)).toBe(true);
    expect(amountWithinTolerance(10, 11.5, 5)).toBe(false);
  });

  it('ignores the sign', () => {
    expect(amountWithinTolerance(-1000, 1000, 0)).toBe(true);
  });

  it('only matches 0 with 0', () => {
    expect(amountWithinTolerance(0, 0, 5)).toBe(true);
    expect(amountWithinTolerance(0, 1, 5)).toBe(false);
  });
});

describe('matchWindowDays', () => {
  it('stays under half the time between payments', () => {
    const s = settings({ recurringMatchWindowDays: 20 });
    expect(matchWindowDays(rent(), s)).toBe(13);
    expect(matchWindowDays(rent({ cadence: 'weekly' }), s)).toBe(3);
    expect(matchWindowDays(rent({ cadence: 'daily' }), s)).toBe(0);
  });

  it('defaults to 1 day', () => {
    expect(matchWindowDays(rent(), settings())).toBe(1);
  });
});

describe('processRecurringRules', () => {
  const april = new Date(2026, 3, 15);

  it('adds every missed payment once, on the right days', () => {
    const result = processRecurringRules([rent()], [], settings({ recurringApplyMode: 'auto' }), april);
    expect(dates(result.newTransactions)).toEqual([
      new Date(2026, 0, 31, 9),
      new Date(2026, 1, 28, 9),
      new Date(2026, 2, 31, 9),
    ]);
    expect(new Set(result.newTransactions.map((t) => t.id)).size).toBe(3);
    expect(result.newTransactions.every((t) => t.amount === -1000 && t.recurringRuleId === 'rent')).toBe(true);
    expect(new Date(result.recurringRules[0]!.nextRunAt)).toEqual(new Date(2026, 3, 30, 9));
  });

  it('adds nothing more when run again', () => {
    const s = settings({ recurringApplyMode: 'auto' });
    const first = processRecurringRules([rent()], [], s, april);
    const again = processRecurringRules(first.recurringRules, first.transactions, s, april);
    expect(again.newTransactions).toEqual([]);
  });

  it('adds nothing more when a second check still has the old next date', () => {
    // Opening and resuming the app can both check before either has saved.
    const s = settings({ recurringApplyMode: 'auto' });
    const first = processRecurringRules([rent()], [], s, april);
    const second = processRecurringRules([rent()], first.transactions, s, april);
    expect(second.newTransactions).toEqual([]);
    expect(second.recurringRules[0]!.nextRunAt).toBe(first.recurringRules[0]!.nextRunAt);
  });

  it('stops at the end date', () => {
    const result = processRecurringRules(
      [rent({ endDate: '2026-02-28' })],
      [],
      settings({ recurringApplyMode: 'auto' }),
      april,
    );
    expect(result.newTransactions).toHaveLength(2);
    expect(result.recurringRules[0]!.active).toBe(false);
  });

  it('adds at most 12 missed payments at once', () => {
    const daily = rent({ cadence: 'daily', dayOfMonth: undefined, nextRunAt: new Date(2026, 2, 1, 9).toISOString() });
    const result = processRecurringRules([daily], [], settings({ recurringApplyMode: 'auto' }), april);
    expect(result.newTransactions).toHaveLength(12);
    expect(new Date(result.recurringRules[0]!.nextRunAt)).toEqual(new Date(2026, 2, 13, 9));
  });

  it('links a payment already added by hand instead of adding one', () => {
    const typed = paid('typed', new Date(2026, 1, 1, 18), 1020);
    const result = processRecurringRules([rent()], [typed], settings(), new Date(2026, 1, 10));
    expect(result.newTransactions).toEqual([]);
    expect(result.pending).toEqual([]);
    expect(result.updatedTransactionIds).toEqual(['typed']);
    expect(result.transactions[0]!.recurringRuleId).toBe('rent');
    expect(new Date(result.recurringRules[0]!.nextRunAt)).toEqual(new Date(2026, 1, 28, 9));
  });

  it('asks about the first payment it cannot find', () => {
    const tooMuch = paid('typed', new Date(2026, 0, 31, 18), 1100);
    const tooLate = paid('late', new Date(2026, 1, 3), 1000);
    const result = processRecurringRules([rent()], [tooMuch, tooLate], settings(), april);
    expect(result.newTransactions).toEqual([]);
    expect(result.updatedTransactionIds).toEqual([]);
    expect(result.pending).toHaveLength(1);
    expect(new Date(result.pending[0]!.dueAt)).toEqual(new Date(2026, 0, 31, 9));
    expect(new Date(result.recurringRules[0]!.nextRunAt)).toEqual(new Date(2026, 0, 31, 9));
  });

  it('does not ask twice', () => {
    const result = processRecurringRules([rent()], [], settings(), april, new Set(['rent']));
    expect(result.pending).toEqual([]);
  });

  it('does not take a payment that belongs to another rule', () => {
    const other = paid('other', new Date(2026, 0, 31, 9), 1000, { recurringRuleId: 'gym' });
    const result = processRecurringRules([rent()], [other], settings(), new Date(2026, 1, 10));
    expect(result.updatedTransactionIds).toEqual([]);
    expect(result.pending).toHaveLength(1);
  });

  it('skips paused rules', () => {
    const result = processRecurringRules(
      [rent({ active: false })],
      [],
      settings({ recurringApplyMode: 'auto' }),
      april,
    );
    expect(result.newTransactions).toEqual([]);
  });

  it('remembers the 31st for rules saved without a day', () => {
    // Saved when February had cut the date to the 28th.
    const old = rent({ dayOfMonth: undefined, nextRunAt: new Date(2026, 1, 28, 9).toISOString() });
    const result = processRecurringRules([old], [], settings({ recurringApplyMode: 'auto' }), april);
    expect(result.recurringRules[0]!.dayOfMonth).toBe(31);
    expect(dates(result.newTransactions)).toEqual([new Date(2026, 1, 28, 9), new Date(2026, 2, 31, 9)]);
  });
});

describe('findRuleForPayment', () => {
  const pay = (at: Date, amount = 1000, type: 'expense' | 'income' = 'expense') => ({ type, amount, at });

  it('finds the recurring payment a bank message is, even a few days early', () => {
    const found = findRuleForPayment([rent()], pay(new Date(2026, 0, 27, 8)), [], settings());
    expect(found?.rule.id).toBe('rent');
    expect(found?.dueAt).toEqual(new Date(2026, 0, 31, 9));
  });

  it('needs the amount and a date near the due date', () => {
    expect(findRuleForPayment([rent()], pay(new Date(2026, 0, 30), 1200), [], settings())).toBeUndefined();
    expect(findRuleForPayment([rent()], pay(new Date(2026, 0, 15)), [], settings())).toBeUndefined();
    expect(findRuleForPayment([rent()], pay(new Date(2026, 0, 30), 1000, 'income'), [], settings())).toBeUndefined();
    expect(findRuleForPayment([rent({ active: false })], pay(new Date(2026, 0, 30)), [], settings())).toBeUndefined();
  });

  it('uses the amount tolerance, and skips a due payment already paid', () => {
    expect(findRuleForPayment([rent()], pay(new Date(2026, 0, 30), 1040), [], settings())).toBeDefined();
    const already = paid('t', new Date(2026, 0, 31, 9), 1000, { recurringRuleId: 'rent' });
    expect(findRuleForPayment([rent()], pay(new Date(2026, 0, 30)), [already], settings())).toBeUndefined();
  });

  it('picks the rule whose due date is closest', () => {
    const gym = rent({ id: 'gym', name: 'Gym', nextRunAt: new Date(2026, 0, 25, 9).toISOString() });
    expect(findRuleForPayment([rent(), gym], pay(new Date(2026, 0, 26)), [], settings())?.rule.id).toBe('gym');
  });
});

import { describe, expect, it } from 'vitest';
import type { Account, Category, Transaction } from '../store/types';
import { categoryBreakdown, getPaymentSplit, merchantBreakdown } from './breakdown';

let n = 0;
const tx = (date: Date, amount: number, changes: Partial<Transaction> = {}): Transaction => ({
  id: `t${++n}`,
  merchant: 'Swiggy',
  amount: -amount,
  createdAt: date.toISOString(),
  icon: 'payments',
  iconColor: 'white',
  type: 'expense',
  categoryId: 'food',
  accountId: 'hdfc',
  paymentMethod: 'upi',
  ...changes,
});

const at = (m: number, d: number) => new Date(2026, m - 1, d, 12);
const categories = [
  { id: 'food', name: 'Food' },
  { id: 'shopping', name: 'Shopping' },
] as Category[];
const transactions = [
  tx(at(12, 5), 400),
  tx(at(12, 9), 600, { merchant: 'swiggy ' }),
  tx(at(11, 5), 300),
  tx(at(10, 5), 500, { merchant: 'Zomato' }),
  tx(at(12, 6), 2000, { merchant: 'Amazon', categoryId: 'shopping', paymentMethod: 'card', accountId: 'card' }),
  tx(at(12, 7), 1000, { merchant: 'Amazon', categoryId: 'shopping', splits: [{ categoryId: 'food', amount: 250 }] }),
];
const now = at(12, 20);

describe('categoryBreakdown', () => {
  it('sums a category over the months, split parts included', () => {
    const food = categoryBreakdown({ transactions, categories }, 'food', now);
    expect(food.thisMonth).toBe(1250);
    expect(food.months.at(-2)!.spent).toBe(300);
    expect(food.usual).toBe(400);
    expect(food.count).toBe(5);
    expect(food.related.map((r) => [r.name, r.amount])).toEqual([
      ['swiggy', 1300],
      ['Zomato', 500],
      ['Amazon', 250],
    ]);
    expect(food.recent[0]!.amount).toBe(600);
  });
});

describe('merchantBreakdown', () => {
  it('puts spellings together and lists the categories', () => {
    const swiggy = merchantBreakdown({ transactions, categories }, 'swiggy', now);
    expect(swiggy).toMatchObject({ thisMonth: 1000, total: 1300, count: 3, averagePayment: 433.33 });
    expect(swiggy.related).toEqual([{ key: 'food', name: 'Food', amount: 1300 }]);
  });
});

describe('getPaymentSplit', () => {
  it('splits spending by method and account', () => {
    const accounts = [
      { id: 'hdfc', name: 'HDFC Bank' },
      { id: 'card', name: 'HDFC Credit Card' },
    ] as Account[];
    const split = getPaymentSplit(transactions, accounts, at(12, 1), at(12, 31));
    expect(split.total).toBe(4000);
    expect(split.byMethod).toEqual([
      { method: 'upi', amount: 2000, count: 3 },
      { method: 'card', amount: 2000, count: 1 },
    ]);
    expect(split.byAccount.map((a) => [a.name, a.amount])).toEqual([
      ['HDFC Bank', 2000],
      ['HDFC Credit Card', 2000],
    ]);
  });
});

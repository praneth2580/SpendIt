import { afterEach, describe, expect, it } from 'vitest';
import type { Account, Category, Transaction } from '../store/types';
import { computeMonthlySpent, syncAccountBalances, syncCategorySpent } from './aggregates';
import { setMonthStartDay } from './month';

const tx = (
  extra: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amount'>,
  date = new Date(2026, 2, 10, 12),
): Transaction => ({
  merchant: extra.id,
  createdAt: date.toISOString(),
  icon: 'payments',
  iconColor: 'white',
  ...extra,
});

const account = (id: string, startingBalance = 0): Account => ({
  id,
  name: id,
  type: 'savings',
  icon: 'account_balance',
  color: 'primary',
  startingBalance,
  balance: startingBalance,
});

const category = (id: string): Category => ({
  id,
  name: id,
  spent: 0,
  budget: 0,
  budgetEnabled: true,
  icon: 'home',
  color: 'primary',
});

afterEach(() => setMonthStartDay(1));

describe('computeMonthlySpent', () => {
  const march = new Date(2026, 2, 20);

  it('adds up expenses in the month only', () => {
    const txs = [
      tx({ id: 'a', type: 'expense', amount: -100 }),
      tx({ id: 'b', type: 'expense', amount: -50 }, new Date(2026, 2, 31, 23)),
      tx({ id: 'feb', type: 'expense', amount: -999 }, new Date(2026, 1, 28)),
      tx({ id: 'apr', type: 'expense', amount: -999 }, new Date(2026, 3, 1, 0)),
      tx({ id: 'salary', type: 'income', amount: 5000 }),
      tx({ id: 'move', type: 'transfer', amount: 300, fromAccountId: 'a', toAccountId: 'b' }),
    ];
    expect(computeMonthlySpent(txs, march)).toBe(150);
  });

  it('takes refunds off the month of the expense', () => {
    const txs = [
      tx({ id: 'shoes', type: 'expense', amount: -100 }),
      tx(
        {
          id: 'back',
          type: 'income',
          amount: 30,
          refundKind: 'refund',
          refundLinks: [{ transactionId: 'shoes', amount: 30 }],
        },
        new Date(2026, 3, 2),
      ),
    ];
    expect(computeMonthlySpent(txs, march)).toBe(70);
    expect(computeMonthlySpent(txs, new Date(2026, 3, 10))).toBe(0);
  });

  it('runs from payday to payday', () => {
    setMonthStartDay(25);
    const txs = [
      tx({ id: 'before', type: 'expense', amount: -10 }, new Date(2026, 2, 24, 12)),
      tx({ id: 'payday', type: 'expense', amount: -20 }, new Date(2026, 2, 25, 9)),
      tx({ id: 'april', type: 'expense', amount: -40 }, new Date(2026, 3, 24, 22)),
      tx({ id: 'next', type: 'expense', amount: -80 }, new Date(2026, 3, 25, 0)),
    ];
    expect(computeMonthlySpent(txs, new Date(2026, 3, 10))).toBe(60);
    expect(computeMonthlySpent(txs, new Date(2026, 2, 10))).toBe(10);
  });
});

describe('syncAccountBalances', () => {
  it('applies expenses, income and transfers to starting balances', () => {
    const accounts = [account('bank', 1000), account('cash', 50)];
    const txs = [
      tx({ id: 'food', type: 'expense', amount: -200, accountId: 'bank' }),
      tx({ id: 'pay', type: 'income', amount: 500, accountId: 'bank' }),
      tx({ id: 'atm', type: 'transfer', amount: 300, fromAccountId: 'bank', toAccountId: 'cash' }),
      tx({ id: 'tea', type: 'expense', amount: -20, accountId: 'cash' }),
    ];
    const [bank, cash] = syncAccountBalances(accounts, txs);
    expect(bank!.balance).toBe(1000);
    expect(cash!.balance).toBe(330);
  });

  it('takes a debt payment off only the account it came from', () => {
    const txs = [
      tx({ id: 'settle', type: 'transfer', amount: 80, fromAccountId: 'bank', personId: 'asha', settlesDebt: true }),
    ];
    expect(syncAccountBalances([account('bank', 100)], txs)[0]!.balance).toBe(20);
  });

  it('leaves accounts alone for entries without one', () => {
    const txs = [
      tx({ id: 'paidForMe', type: 'expense', amount: -500, paidById: 'asha' }),
      tx({ id: 'elsewhere', type: 'expense', amount: -5, accountId: 'deleted' }),
    ];
    const result = syncAccountBalances([account('bank', 100)], txs);
    expect(result).toHaveLength(1);
    expect(result[0]!.balance).toBe(100);
  });
});

describe('syncCategorySpent', () => {
  it('splits an expense and its refund across categories', () => {
    const txs = [
      tx({ id: 'shop', type: 'expense', amount: -100, categoryId: 'food', splits: [{ categoryId: 'home', amount: 40 }] }),
      tx({
        id: 'back',
        type: 'income',
        amount: 50,
        refundLinks: [{ transactionId: 'shop', amount: 50 }],
      }),
    ];
    const [food, home] = syncCategorySpent([category('food'), category('home')], txs, new Date(2026, 2, 15));
    expect(food!.spent).toBe(30);
    expect(home!.spent).toBe(20);
  });
});

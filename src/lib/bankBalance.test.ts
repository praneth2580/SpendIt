import { describe, expect, it } from 'vitest';
import type { Account, Transaction } from '../store/types';
import { balanceAt, bankBalanceGap, withBankBalance } from './bankBalance';

const account: Account = {
  id: 'hdfc',
  name: 'HDFC Bank',
  type: 'savings',
  icon: 'account_balance',
  color: 'primary',
  startingBalance: 10_000,
  balance: 0,
};

const spend = (id: string, amount: number, at: string): Transaction => ({
  id,
  merchant: 'Shop',
  amount: -amount,
  createdAt: at,
  icon: 'payments',
  iconColor: 'white',
  type: 'expense',
  accountId: 'hdfc',
});

const transactions = [
  spend('1', 500, '2026-12-20T10:00:00.000Z'),
  spend('2', 300, '2026-12-22T10:00:00.000Z'),
];

describe('bank balance', () => {
  it('works out SpendIt’s balance at a moment', () => {
    expect(balanceAt(account, transactions, new Date('2026-12-21T00:00:00.000Z'))).toBe(9_500);
    expect(balanceAt(account, transactions, new Date('2026-12-23T00:00:00.000Z'))).toBe(9_200);
  });

  it('shows the gap with the bank at the time of its message', () => {
    const reported = { ...account, reportedBalance: { amount: 9_000, at: '2026-12-21T00:00:00.000Z' } };
    expect(bankBalanceGap(reported, transactions)).toBe(-500);
    const agrees = { ...account, reportedBalance: { amount: 9_500.4, at: '2026-12-21T00:00:00.000Z' } };
    expect(bankBalanceGap(agrees, transactions)).toBeUndefined();
  });

  it('sets the starting balance of an account made from a message', () => {
    const fresh = { ...account, startingBalance: 0, matchBankBalance: true };
    const next = withBankBalance(fresh, transactions, 12_000, new Date('2026-12-22T10:00:00.000Z'))!;
    // 0 - 800 spent = -800, so the start has to be 12,800.
    expect(next.startingBalance).toBe(12_800);
    expect(next.matchBankBalance).toBeUndefined();
    expect(bankBalanceGap(next, transactions)).toBeUndefined();
  });

  it('keeps the latest message and leaves cards alone', () => {
    const seen = { ...account, reportedBalance: { amount: 1, at: '2026-12-22T10:00:00.000Z' } };
    expect(withBankBalance(seen, transactions, 2, new Date('2026-12-21T00:00:00.000Z'))).toBeUndefined();
    expect(withBankBalance({ ...account, type: 'credit' }, transactions, 2, new Date())).toBeUndefined();
  });
});

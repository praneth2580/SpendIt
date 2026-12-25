import type { Account, Transaction } from '../store/types';
import { syncAccountBalances } from './aggregates';
import { roundMoney } from './refunds';

/** What SpendIt thinks the account held at `at`, counting entries up to then. */
export function balanceAt(account: Account, transactions: Transaction[], at: Date): number {
  const until = at.getTime();
  const before = transactions.filter((tx) => new Date(tx.createdAt).getTime() <= until);
  const [synced] = syncAccountBalances([{ ...account, balance: account.startingBalance }], before);
  return roundMoney(synced?.balance ?? account.startingBalance);
}

/**
 * How far the bank's balance from its last message is from SpendIt's at the same moment.
 * Undefined when there is no message balance, or they agree to the rupee.
 */
export function bankBalanceGap(account: Account, transactions: Transaction[]): number | undefined {
  const reported = account.reportedBalance;
  if (!reported) return undefined;
  const gap = roundMoney(reported.amount - balanceAt(account, transactions, new Date(reported.at)));
  return Math.abs(gap) < 1 ? undefined : gap;
}

/** The account with the bank's balance remembered, and matched if it was waiting for one. */
export function withBankBalance(
  account: Account,
  transactions: Transaction[],
  amount: number,
  at: Date,
): Account | undefined {
  if (account.type === 'credit') return undefined;
  const iso = at.toISOString();
  // A message read late says less than the one already seen.
  if (account.reportedBalance && account.reportedBalance.at > iso) return undefined;
  const next: Account = { ...account, reportedBalance: { amount, at: iso } };
  if (account.matchBankBalance) {
    next.startingBalance = roundMoney(account.startingBalance + amount - balanceAt(account, transactions, at));
    delete next.matchBankBalance;
  }
  return next;
}

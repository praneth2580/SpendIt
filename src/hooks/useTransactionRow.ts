import { useMemo } from 'react';
import { getAccountMap, getCategoryMap } from '../lib/aggregates';
import { getRefundedByExpense } from '../lib/refunds';
import type { Transaction } from '../store/types';
import { useAppSelector } from '../store/hooks';

/** Looks up everything a TransactionRow shows. */
export function useTransactionRow() {
  const { transactions, categories, accounts, people, settings } = useAppSelector((s) => s.app);
  const categoryMap = useMemo(() => getCategoryMap(categories), [categories]);
  const accountMap = useMemo(() => getAccountMap(accounts), [accounts]);
  const personMap = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const refunded = useMemo(() => getRefundedByExpense(transactions), [transactions]);

  return (tx: Transaction) => ({
    transaction: tx,
    currency: settings.currency,
    category: categoryMap.get(tx.categoryId ?? ''),
    account: accountMap.get(tx.accountId ?? ''),
    fromAccount: accountMap.get(tx.fromAccountId ?? ''),
    toAccount: accountMap.get(tx.toAccountId ?? ''),
    person: personMap.get(tx.personId ?? ''),
    payer: personMap.get(tx.paidById ?? ''),
    refundedAmount: refunded.get(tx.id),
    to: `/transactions/${tx.id}`,
  });
}

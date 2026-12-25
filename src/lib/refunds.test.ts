import { describe, expect, it } from 'vitest';
import type { Transaction } from '../store/types';
import {
  getLinkedRefundTotal,
  getNetExpense,
  getRefundedByExpense,
  reconcileRefundLinks,
} from './refunds';

let day = 0;
const tx = (extra: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amount'>): Transaction => ({
  merchant: extra.id,
  createdAt: new Date(2026, 0, 1 + day++).toISOString(),
  icon: 'payments',
  iconColor: 'white',
  ...extra,
});
const expense = (id: string, amount: number) => tx({ id, type: 'expense', amount: -amount });
const refund = (id: string, amount: number, links: [string, number][]) =>
  tx({
    id,
    type: 'income',
    amount,
    refundKind: 'refund',
    refundLinks: links.map(([transactionId, linked]) => ({ transactionId, amount: linked })),
  });

describe('refund totals', () => {
  it('adds up refunds per expense', () => {
    const txs = [refund('r1', 30, [['e1', 30]]), refund('r2', 20, [['e1', 10], ['e2', 10]])];
    const refunded = getRefundedByExpense(txs);
    expect(refunded.get('e1')).toBe(40);
    expect(refunded.get('e2')).toBe(10);
    expect(getRefundedByExpense(txs, 'r1').get('e1')).toBe(10);
  });

  it('only counts income', () => {
    const odd = { ...refund('r1', 30, [['e1', 30]]), type: 'expense' as const };
    expect(getRefundedByExpense([odd]).size).toBe(0);
    expect(getLinkedRefundTotal(odd)).toBe(0);
  });

  it('keeps cents exact', () => {
    const txs = [refund('r1', 0.1, [['e1', 0.1]]), refund('r2', 0.2, [['e1', 0.2]])];
    expect(getRefundedByExpense(txs).get('e1')).toBe(0.3);
    expect(getLinkedRefundTotal(refund('r3', 1, [['a', 0.1], ['b', 0.2]]))).toBe(0.3);
  });

  it('lowers the expense, never below 0', () => {
    const e1 = expense('e1', 100);
    expect(getNetExpense(e1, new Map())).toBe(100);
    expect(getNetExpense(e1, new Map([['e1', 30]]))).toBe(70);
    expect(getNetExpense(e1, new Map([['e1', 150]]))).toBe(0);
  });
});

describe('reconcileRefundLinks', () => {
  // Newest first, as the store keeps them.
  it('leaves good links alone', () => {
    const r1 = refund('r1', 30, [['e1', 30]]);
    const txs = [r1, expense('e1', 100)];
    const result = reconcileRefundLinks(txs);
    expect(result.changedIds).toEqual([]);
    expect(result.transactions[0]).toBe(r1);
  });

  it('drops links to expenses that are gone', () => {
    const result = reconcileRefundLinks([refund('r1', 30, [['deleted', 30]])]);
    expect(result.changedIds).toEqual(['r1']);
    expect(result.transactions[0]!.refundLinks).toBeUndefined();
    expect(result.transactions[0]!.refundKind).toBeUndefined();
  });

  it('puts no more on an expense than it cost', () => {
    const result = reconcileRefundLinks([refund('r1', 80, [['e1', 80]]), expense('e1', 50)]);
    expect(result.transactions[0]!.refundLinks).toEqual([{ transactionId: 'e1', amount: 50 }]);
    expect(result.transactions[0]!.refundKind).toBe('refund');
  });

  it('links no more than the refund itself', () => {
    const result = reconcileRefundLinks([
      refund('r1', 40, [['e1', 30], ['e2', 30]]),
      expense('e2', 100),
      expense('e1', 100),
    ]);
    expect(result.transactions[0]!.refundLinks).toEqual([
      { transactionId: 'e1', amount: 30 },
      { transactionId: 'e2', amount: 10 },
    ]);
  });

  it('lets the older refund keep its part', () => {
    const result = reconcileRefundLinks([
      refund('newer', 50, [['e1', 50]]),
      refund('older', 70, [['e1', 70]]),
      expense('e1', 100),
    ]);
    expect(result.changedIds).toEqual(['newer']);
    expect(result.transactions[0]!.refundLinks).toEqual([{ transactionId: 'e1', amount: 30 }]);
    expect(result.transactions[1]!.refundLinks).toEqual([{ transactionId: 'e1', amount: 70 }]);
  });

  it('does not link to income', () => {
    const result = reconcileRefundLinks([
      refund('r1', 10, [['i1', 10]]),
      tx({ id: 'i1', type: 'income', amount: 100 }),
    ]);
    expect(result.transactions[0]!.refundLinks).toBeUndefined();
  });
});

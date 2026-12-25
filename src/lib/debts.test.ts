import { describe, expect, it } from 'vitest';
import type { Person, Transaction } from '../store/types';
import { buildSettlement, getDebt, getDebts, resolveShares } from './debts';

let day = 0;
const tx = (extra: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amount'>): Transaction => ({
  merchant: extra.id,
  createdAt: new Date(2026, 0, 1 + day++).toISOString(),
  icon: 'payments',
  iconColor: 'white',
  ...extra,
});
const repayment = (id: string, amount: number, links: [string, number][], personId?: string) =>
  tx({
    id,
    type: 'income',
    amount,
    personId,
    refundKind: 'repayment',
    refundLinks: links.map(([transactionId, linked]) => ({ transactionId, amount: linked })),
  });

const asha: Person = { id: 'asha', name: 'Asha' };

describe('getDebts', () => {
  it('counts what each person owes for a shared bill', () => {
    const dinner = tx({
      id: 'dinner',
      type: 'expense',
      amount: -300,
      accountId: 'bank',
      shares: [
        { personId: 'asha', amount: 100 },
        { personId: 'ravi', amount: 100 },
      ],
    });
    const debts = getDebts([dinner]);
    expect(debts.get('asha')).toMatchObject({ owed: 100, owing: 0, balance: 100 });
    expect(debts.get('ravi')?.balance).toBe(100);
  });

  it('takes off what they paid back', () => {
    const dinner = tx({ id: 'dinner', type: 'expense', amount: -300, shares: [{ personId: 'asha', amount: 100 }] });
    const back = repayment('back', 60, [['dinner', 60]], 'asha');
    expect(getDebt([dinner, back], 'asha')).toMatchObject({ owed: 40, balance: 40 });
  });

  it('gives a repayment without a name to the only person sharing', () => {
    const one = tx({ id: 'one', type: 'expense', amount: -200, shares: [{ personId: 'asha', amount: 100 }] });
    const two = tx({
      id: 'two',
      type: 'expense',
      amount: -300,
      shares: [
        { personId: 'asha', amount: 100 },
        { personId: 'ravi', amount: 100 },
      ],
    });
    const unnamed = repayment('unnamed', 150, [['one', 100], ['two', 50]]);
    const debts = getDebts([one, two, unnamed]);
    expect(debts.get('asha')?.theyOwe.map((i) => [i.tx.id, i.amount])).toEqual([['two', 100]]);
    expect(debts.get('ravi')?.owed).toBe(100);
  });

  it('counts what you owe someone who paid for you', () => {
    const cab = tx({ id: 'cab', type: 'expense', amount: -500, paidById: 'asha' });
    expect(getDebt([cab], 'asha')).toMatchObject({ owed: 0, owing: 500, balance: -500 });
  });

  it('pays back the oldest first', () => {
    const first = tx({ id: 'first', type: 'expense', amount: -100, paidById: 'asha' });
    const second = tx({ id: 'second', type: 'expense', amount: -200, paidById: 'asha' });
    const settle = tx({ id: 'settle', type: 'transfer', amount: 150, personId: 'asha', settlesDebt: true });
    const debt = getDebt([second, settle, first], 'asha');
    expect(debt.youOwe.map((i) => [i.tx.id, i.amount])).toEqual([['second', 150]]);
    expect(debt.owing).toBe(150);
  });

  it('gives nothing for someone with no shared money', () => {
    expect(getDebt([], 'nobody')).toMatchObject({ owed: 0, owing: 0, balance: 0 });
  });
});

describe('buildSettlement', () => {
  it('sets off what you owe each other, then settles the rest', () => {
    const dinner = tx({ id: 'dinner', type: 'expense', amount: -200, accountId: 'bank', shares: [{ personId: 'asha', amount: 100 }] });
    const cab = tx({ id: 'cab', type: 'expense', amount: -40, paidById: 'asha' });
    const txs = [dinner, cab];
    const debt = getDebt(txs, 'asha');
    expect(debt.balance).toBe(60);

    const entries = buildSettlement({ person: asha, debt, amount: 60, accountId: 'bank', transactions: txs });
    const offset = entries.filter((e) => e.offsetId);
    expect(offset).toHaveLength(2);
    expect(offset[0]!.offsetId).toBe(offset[1]!.offsetId);
    expect(offset.map((e) => [e.type, e.amount])).toEqual([
      ['income', 40],
      ['transfer', 40],
    ]);
    // Setting off moves no money.
    expect(offset.every((e) => !e.accountId && !e.fromAccountId)).toBe(true);
    const rest = entries.find((e) => !e.offsetId)!;
    expect(rest).toMatchObject({ type: 'income', amount: 60, accountId: 'bank' });

    const after = [...txs, ...entries.map((e) => ({ ...e, createdAt: new Date(2026, 5, 1).toISOString() }))];
    expect(getDebt(after, 'asha')).toMatchObject({ owed: 0, owing: 0, balance: 0 });
  });

  it('pays someone back from an account', () => {
    const cab = tx({ id: 'cab', type: 'expense', amount: -80, paidById: 'asha' });
    const debt = getDebt([cab], 'asha');
    const entries = buildSettlement({ person: asha, debt, amount: 80, accountId: 'bank', transactions: [cab] });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ type: 'transfer', amount: 80, fromAccountId: 'bank', settlesDebt: true });
    const after = [cab, { ...entries[0]!, createdAt: new Date(2026, 5, 1).toISOString() }];
    expect(getDebt(after, 'asha').balance).toBe(0);
  });
});

describe('resolveShares', () => {
  it('splits equally and you keep the leftover cent', () => {
    const result = resolveShares({ people: ['asha', 'ravi'], custom: {} }, 100);
    expect(result.shares).toEqual([
      { personId: 'asha', amount: 33.33 },
      { personId: 'ravi', amount: 33.33 },
    ]);
    expect(result.mine).toBe(33.34);
    expect(result.error).toBeUndefined();
  });

  it('splits what is left after typed amounts', () => {
    const result = resolveShares({ people: ['asha', 'ravi'], custom: { asha: '50' } }, 100);
    expect(result.shares).toEqual([
      { personId: 'asha', amount: 50 },
      { personId: 'ravi', amount: 25 },
    ]);
    expect(result.mine).toBe(25);
  });

  it('says when the parts are more than the bill', () => {
    const result = resolveShares({ people: ['asha', 'ravi'], custom: { asha: '80', ravi: '30' } }, 100);
    expect(result.mine).toBe(-10);
    expect(result.error).toBe('The parts add up to more than the bill.');
  });

  it('needs an amount for each person', () => {
    const result = resolveShares({ people: ['asha'], custom: { asha: '0' } }, 100);
    expect(result.error).toBe('Enter an amount for each person.');
  });

  it('works out your part when someone else paid', () => {
    expect(resolveShares({ paidById: 'asha', people: [], custom: {} }, 90)).toEqual({
      shares: [],
      mine: 45,
      error: undefined,
    });
    expect(resolveShares({ paidById: 'asha', people: [], custom: { me: '100' } }, 90).error).toBe(
      'Your part is more than the bill.',
    );
  });
});

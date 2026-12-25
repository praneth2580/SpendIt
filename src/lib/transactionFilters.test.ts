import { describe, expect, it } from 'vitest';
import type { Account, Category, Person, Transaction } from '../store/types';
import { applyTransactionFilters, makeSearchMatcher } from './transactionFilters';

const base: Transaction = {
  id: '1',
  merchant: 'Swiggy',
  amount: -499.5,
  createdAt: '2026-12-01T10:00:00.000Z',
  icon: 'restaurant',
  iconColor: 'white',
  type: 'expense',
  categoryId: 'food',
  accountId: 'hdfc',
  note: 'Birthday dinner',
  tags: ['goa-trip'],
  personId: 'p1',
};

const context = {
  people: [{ id: 'p1', name: 'Asha', aliases: ['Ash'] }] as Person[],
  categories: [{ id: 'food', name: 'Food' }] as Category[],
  accounts: [{ id: 'hdfc', name: 'Salary', type: 'savings', bankId: 'hdfc' }] as Account[],
};

const finds = (query: string, tx: Transaction = base) => makeSearchMatcher(query, context)(tx);

describe('search', () => {
  it('finds the name, note, category, account, bank and person', () => {
    for (const query of ['swig', 'birthday', 'food', 'salary', 'hdfc', 'asha', 'ash']) {
      expect(finds(query), query).toBe(true);
    }
  });

  it('finds tags with or without #', () => {
    expect(finds('#goa')).toBe(true);
    expect(finds('goa-trip')).toBe(true);
    expect(finds('#food')).toBe(false);
  });

  it('finds an amount, with or without paise or symbol', () => {
    expect(finds('499')).toBe(true);
    expect(finds('499.5')).toBe(true);
    expect(finds('₹499.50')).toBe(true);
    expect(finds('49')).toBe(false);
    expect(finds('1,200', { ...base, amount: -1200 })).toBe(true);
  });

  it('needs every word to match somewhere', () => {
    expect(finds('swiggy dinner')).toBe(true);
    expect(finds('swiggy lunch')).toBe(false);
  });

  it('filters by tag', () => {
    const other = { ...base, id: '2', tags: undefined };
    expect(applyTransactionFilters([base, other], { preset: 'all', tag: 'goa-trip' })).toEqual([base]);
  });
});

import { describe, expect, it } from 'vitest';
import type { RecurringRule, Transaction } from '../store/types';
import { buildTransactionFromRule } from './recurring';
import { getSalary, isSalary, isSalaryRule, isSalaryText, nextSalary } from './salary';

const income = (id: string, merchant: string, at: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  merchant,
  amount: 85_000,
  createdAt: at,
  icon: 'arrow_downward',
  iconColor: 'secondary',
  type: 'income',
  ...extra,
});

const rule = (name: string, extra: Partial<RecurringRule> = {}): RecurringRule => ({
  id: name,
  name,
  amount: 85_000,
  type: 'income',
  cadence: 'monthly',
  interval: 1,
  startDate: '2026-01-01',
  nextRunAt: '2027-01-01T09:00:00.000Z',
  active: true,
  ...extra,
});

describe('salary', () => {
  it('recognises how banks word it', () => {
    expect(isSalaryText('Rs 85,000 credited to A/c XX12 by NEFT ACME PVT LTD SALARY DEC26')).toBe(true);
    expect(isSalaryText('INR 85000 credited ... Info: NEFT CR-ACME-SAL')).toBe(true);
    expect(isSalaryText('Rs 500 credited from RAHUL via UPI')).toBe(false);
    // Words that only start like it don't count.
    expect(isSalaryText('Rs 999 credited, SALE refund')).toBe(false);
  });

  it('marks income by flag or by name, never spending', () => {
    expect(isSalary(income('1', 'Acme', '2026-12-01T10:00:00Z', { salary: true }))).toBe(true);
    expect(isSalary(income('2', 'December salary', '2026-12-01T10:00:00Z'))).toBe(true);
    expect(isSalary(income('3', 'Freelance', '2026-12-01T10:00:00Z'))).toBe(false);
    expect(isSalary({ ...income('4', 'Salary', '2026-12-01T10:00:00Z'), type: 'expense', amount: -5 })).toBe(false);
  });

  it('marks what a salary rule records', () => {
    expect(isSalaryRule(rule('Salary'))).toBe(true);
    expect(isSalaryRule(rule('Rent', { type: 'expense' }))).toBe(false);
    const tx = buildTransactionFromRule(rule('Salary'), new Date(2026, 11, 1, 9));
    expect(tx).toMatchObject({ salary: true, icon: 'work' });
  });

  it('totals a month’s salary and finds the next one', () => {
    const txs = [
      income('a', 'Salary', '2026-12-01T10:00:00Z'),
      income('b', 'Bonus', '2026-12-15T10:00:00Z', { salary: true, amount: 10_000 }),
      income('c', 'Salary', '2026-11-01T10:00:00Z'),
    ];
    const december = getSalary(txs, new Date('2026-12-01T00:00:00Z'), new Date('2027-01-01T00:00:00Z'));
    expect(december.total).toBe(95_000);
    expect(december.last?.id).toBe('b');
    expect(nextSalary([rule('Rent', { type: 'expense' }), rule('Salary')])?.id).toBe('Salary');
  });
});

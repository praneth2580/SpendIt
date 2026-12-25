import { describe, expect, it } from 'vitest';
import type { Loan } from '../store/types';
import { computeEmi, getLoanStatus, loanSchedule } from './loans';

const loan = (changes: Partial<Loan> = {}): Loan => ({
  id: 'l1',
  name: 'Home',
  principal: 1_000_000,
  annualRate: 9,
  tenureMonths: 240,
  firstEmiOn: '2026-01-05',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...changes,
});

describe('computeEmi', () => {
  it('matches the bank formula', () => {
    expect(computeEmi(1_000_000, 9, 240)).toBe(8997.26);
  });

  it('splits evenly without interest', () => {
    expect(computeEmi(12_000, 0, 12)).toBe(1000);
  });
});

describe('loanSchedule', () => {
  it('pays the loan off exactly in its months', () => {
    const schedule = loanSchedule(loan());
    expect(schedule).toHaveLength(240);
    expect(schedule.at(-1)!.balance).toBe(0);
    const principal = schedule.reduce((sum, p) => sum + p.principal, 0);
    expect(principal).toBeCloseTo(1_000_000, 1);
    expect(schedule[0]!.interest).toBe(7500);
  });

  it('keeps the day of the month, using the last day in short months', () => {
    const schedule = loanSchedule(loan({ firstEmiOn: '2026-01-31', tenureMonths: 3 }));
    expect(schedule.map((p) => p.date.getDate())).toEqual([31, 28, 31]);
  });

  it('ends sooner with a higher EMI', () => {
    expect(loanSchedule(loan({ emi: 12_000 })).length).toBeLessThan(240);
  });

  it('is empty when the EMI doesn’t cover the interest', () => {
    expect(loanSchedule(loan({ emi: 5000 }))).toEqual([]);
    expect(getLoanStatus(loan({ emi: 5000 })).neverEnds).toBe(true);
  });
});

describe('getLoanStatus', () => {
  it('counts EMIs up to today as paid', () => {
    const status = getLoanStatus(loan(), new Date(2026, 2, 5, 8));
    expect(status.paid).toBe(3);
    expect(status.next?.number).toBe(4);
    expect(status.outstanding).toBeLessThan(1_000_000);
    expect(status.interestPaid + status.principalPaid).toBeCloseTo(3 * 8997.26, 0);
  });

  it('owes everything before the first EMI', () => {
    const status = getLoanStatus(loan(), new Date(2025, 11, 1));
    expect(status).toMatchObject({ paid: 0, outstanding: 1_000_000, interestPaid: 0 });
  });
});

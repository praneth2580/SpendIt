import { describe, expect, it } from 'vitest';
import type { AppSettings, Loan, RecurringRule, Transaction } from '../store/types';
import { getBills, getUpcomingBills } from './billCalendar';

const settings: AppSettings = {
  currency: 'INR',
  theme: 'dark',
  monthlyBudget: 0,
  startingNetWorth: 0,
  netWorthChangePercent: 0,
  smsAutoImport: false,
  smsImportMode: 'confirm',
  cardBills: [{ id: 'hdfc', name: 'HDFC card 1234', amount: 5000, dueOn: '2026-12-20' }],
};

const rent: RecurringRule = {
  id: 'rent',
  name: 'Rent',
  amount: 15_000,
  type: 'expense',
  categoryId: 'home',
  accountId: 'a1',
  cadence: 'monthly',
  interval: 1,
  startDate: '2026-11-05',
  nextRunAt: new Date(2026, 11, 5, 10).toISOString(),
  dayOfMonth: 5,
  active: true,
};

const loan: Loan = {
  id: 'car',
  name: 'Car',
  principal: 120_000,
  annualRate: 0,
  tenureMonths: 12,
  firstEmiOn: '2026-11-10',
  createdAt: '2026-11-01T00:00:00.000Z',
};

const paidRent: Transaction = {
  id: 'tx1',
  merchant: 'Rent',
  amount: -15_000,
  createdAt: new Date(2026, 10, 5, 10).toISOString(),
  icon: 'home',
  iconColor: 'white',
  type: 'expense',
  recurringRuleId: 'rent',
};

const input = { recurringRules: [rent], transactions: [paidRent], settings, loans: [loan] };
const december = [new Date(2026, 11, 1), new Date(2027, 0, 1)] as const;

describe('getBills', () => {
  it('lists recurring payments, card bills and EMIs in the month', () => {
    const bills = getBills(input, ...december, new Date(2026, 11, 15));
    expect(bills.map((b) => [b.name, b.date.getDate(), b.paid])).toEqual([
      ['Rent', 5, false],
      ['Car EMI', 10, true],
      ['HDFC card 1234 bill', 20, false],
    ]);
  });

  it('shows recorded payments of past months as paid', () => {
    const bills = getBills(input, new Date(2026, 10, 1), new Date(2026, 11, 1));
    expect(bills.find((b) => b.name === 'Rent')).toMatchObject({ paid: true, amount: 15_000 });
  });

  it('leaves coming EMIs and recorded ones to the loan’s recurring payment', () => {
    const linked = { ...loan, recurringRuleId: 'rent' };
    const ahead = getBills({ ...input, loans: [linked] }, ...december, new Date(2026, 11, 1));
    expect(ahead.some((b) => b.kind === 'loan')).toBe(false);
    const recorded = getBills(
      { ...input, loans: [linked] },
      new Date(2026, 10, 1),
      new Date(2026, 11, 1),
      new Date(2026, 11, 15),
    );
    expect(recorded.some((b) => b.kind === 'loan')).toBe(false);
  });

  it('shows EMIs paid before the loan was added', () => {
    const linked = { ...loan, recurringRuleId: 'rent' };
    const bills = getBills({ ...input, loans: [linked] }, ...december, new Date(2026, 11, 15));
    expect(bills.find((b) => b.kind === 'loan')).toMatchObject({ name: 'Car EMI', paid: true });
  });
});

describe('getUpcomingBills', () => {
  it('keeps unpaid money going out, overdue ones included', () => {
    const bills = getUpcomingBills(input, 10, new Date(2026, 11, 15));
    expect(bills.map((b) => b.name)).toEqual(['Rent', 'HDFC card 1234 bill']);
  });
});

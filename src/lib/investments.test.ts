import { describe, expect, it } from 'vitest';
import type { Investment, Transaction } from '../store/types';
import {
  currentValue,
  getPerformance,
  investedAmount,
  maturityValue,
  rdInstalments,
  recordInstalments,
  totalUnits,
  xirr,
} from './investments';
import { parseNavFile, searchSchemes, withLatestNav } from './nav';

const base = (changes: Partial<Investment>): Investment => ({
  id: 'i1',
  kind: 'mutual_fund',
  name: 'Fund',
  lots: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  ...changes,
});

const today = new Date(2026, 11, 25);

describe('values', () => {
  it('values funds by units and NAV', () => {
    const fund = base({
      lots: [
        { id: 'a', date: '2026-01-10', amount: 10_000, units: 100 },
        { id: 'b', date: '2026-06-10', amount: 6_000, units: 50 },
      ],
      price: 120,
    });
    expect(totalUnits(fund)).toBe(150);
    expect(investedAmount(fund)).toBe(16_000);
    expect(currentValue(fund, today)).toBe(18_000);
  });

  it('falls back to what was invested without a price', () => {
    expect(currentValue(base({ lots: [{ id: 'a', date: '2026-01-10', amount: 5_000, units: 10 }] }), today)).toBe(5_000);
  });

  it('compounds a fixed deposit quarterly up to maturity', () => {
    const fd = base({
      kind: 'fd',
      rate: 7,
      startDate: '2025-12-25',
      maturityDate: '2027-12-25',
      lots: [{ id: 'a', date: '2025-12-25', amount: 100_000 }],
    });
    expect(currentValue(fd, today)).toBeCloseTo(100_000 * 1.0175 ** 4, -1);
    expect(maturityValue(fd)).toBeCloseTo(100_000 * 1.0175 ** 8, -1);
  });

  it('counts a recurring deposit’s instalments up to today', () => {
    const rd = base({
      kind: 'rd',
      rate: 6.5,
      startDate: '2026-10-05',
      maturityDate: '2027-10-05',
      monthly: { amount: 5_000, accountId: '', active: true },
    });
    expect(rdInstalments(rd, today)).toHaveLength(3);
    expect(investedAmount(rd, today)).toBe(15_000);
    expect(currentValue(rd, today)).toBeGreaterThan(15_000);
    expect(rdInstalments(rd, new Date(2030, 0, 1))).toHaveLength(12);
  });

  it('adds money put in after the last statement balance', () => {
    const ppf = base({
      kind: 'ppf',
      balance: 200_000,
      balanceDate: '2026-04-01',
      lots: [
        { id: 'a', date: '2026-03-01', amount: 50_000 },
        { id: 'b', date: '2026-08-01', amount: 20_000 },
      ],
    });
    expect(currentValue(ppf, today)).toBe(220_000);
  });
});

describe('returns', () => {
  it('works out a yearly return', () => {
    const rate = xirr([
      { date: new Date(2025, 0, 1), amount: -1_000 },
      { date: new Date(2026, 0, 1), amount: 1_100 },
    ]);
    expect(rate).toBeCloseTo(0.1, 3);
  });

  it('has none without both money in and out', () => {
    expect(xirr([{ date: new Date(2025, 0, 1), amount: -1_000 }])).toBeUndefined();
  });

  it('sums a portfolio', () => {
    const perf = getPerformance(
      [
        base({ lots: [{ id: 'a', date: '2025-12-25', amount: 10_000, units: 100 }], price: 110 }),
        base({ id: 'i2', kind: 'gold', balance: 5_000, lots: [{ id: 'b', date: '2025-12-25', amount: 5_000 }] }),
      ],
      today,
    );
    expect(perf).toMatchObject({ value: 16_000, invested: 15_000, gain: 1_000 });
    expect(perf.annualReturn).toBeCloseTo(1_000 / 15_000, 1);
  });
});

describe('recordInstalments', () => {
  const sip = (id: string, date: string): Transaction => ({
    id,
    merchant: 'SIP: Fund',
    amount: 2_000,
    createdAt: `${date}T10:00:00.000Z`,
    icon: 'swap_horiz',
    iconColor: 'primary',
    type: 'transfer',
    fromAccountId: 'hdfc',
    recurringRuleId: 'rule',
  });

  it('adds each instalment once, with units at the latest NAV', () => {
    const fund = base({ price: 50, monthly: { amount: 2_000, accountId: 'hdfc', recurringRuleId: 'rule', active: true } });
    const once = recordInstalments(fund, [sip('t1', '2026-11-05')]);
    expect(once.lots).toEqual([
      { id: 'sip-t1', date: '2026-11-05', amount: 2_000, transactionId: 't1', units: 40, estimated: true },
    ]);
    expect(recordInstalments(once, [sip('t1', '2026-11-05')])).toBe(once);
  });

  it('drops the lot of an instalment that was deleted', () => {
    const fund = base({
      lots: [{ id: 'sip-t1', date: '2026-11-05', amount: 2_000, transactionId: 't1', units: 40 }],
    });
    expect(recordInstalments(fund, []).lots).toEqual([]);
  });
});

describe('AMFI NAV file', () => {
  const text = [
    'Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date',
    ' ',
    'Open Ended Schemes(Equity Scheme - Flexi Cap Fund)',
    'PPFAS Mutual Fund',
    '122639;INF879O01027;-;Parag Parikh Flexi Cap Fund;Direct Plan;Growth;95.6431;24-Dec-2026',
    '122640;INF879O01035;-;Parag Parikh Flexi Cap Fund;Regular Plan;Growth;88.1200;24-Dec-2026',
    '111111;INF000000000;-;Closed Fund;Direct Plan;Growth;N.A.;24-Dec-2026',
    '120503;INF209K01YN0;INF209K01YO8;Aditya Birla Sun Life Liquid Fund - Direct - Growth;412.5;23-Dec-2026',
  ].join('\n');

  it('reads funds with or without plan columns, and skips the rest', () => {
    const schemes = parseNavFile(text);
    expect(schemes).toHaveLength(3);
    expect(schemes[0]).toEqual({
      code: '122639',
      name: 'Parag Parikh Flexi Cap Fund - Direct Plan - Growth',
      nav: 95.6431,
      date: '2026-12-24',
    });
  });

  it('searches by every word', () => {
    const schemes = parseNavFile(text);
    expect(searchSchemes(schemes, 'parag direct').map((s) => s.code)).toEqual(['122639']);
    expect(searchSchemes(schemes, 'flexi')).toHaveLength(2);
  });

  it('updates the NAV of held funds', () => {
    const schemes = parseNavFile(text);
    const held = base({ schemeCode: '122639', price: 90, priceDate: '2026-12-20' });
    expect(withLatestNav([held], schemes)).toEqual([{ ...held, price: 95.6431, priceDate: '2026-12-24' }]);
    expect(withLatestNav([{ ...held, price: 95.6431, priceDate: '2026-12-24' }], schemes)).toEqual([]);
  });
});

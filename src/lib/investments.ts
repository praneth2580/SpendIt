import type { Investment, InvestmentKind, InvestmentLot, Transaction } from '../store/types';
import { parseDay, toDay } from './loans';
import { addMonths } from './recurring';
import { roundMoney } from './refunds';

const DAY = 86_400_000;

export const KIND_INFO: Record<
  InvestmentKind,
  { label: string; plural: string; icon: string; units?: boolean }
> = {
  mutual_fund: { label: 'Mutual fund', plural: 'Mutual funds', icon: 'show_chart', units: true },
  stock: { label: 'Stock', plural: 'Stocks', icon: 'candlestick_chart', units: true },
  fd: { label: 'Fixed deposit', plural: 'Fixed deposits', icon: 'lock_clock' },
  rd: { label: 'Recurring deposit', plural: 'Recurring deposits', icon: 'event_repeat' },
  ppf: { label: 'PPF', plural: 'PPF', icon: 'account_balance' },
  epf: { label: 'EPF', plural: 'EPF', icon: 'work' },
  nps: { label: 'NPS', plural: 'NPS', icon: 'elderly' },
  gold: { label: 'Gold', plural: 'Gold', icon: 'diamond' },
  other: { label: 'Other', plural: 'Other', icon: 'savings' },
};

export const KIND_ORDER: InvestmentKind[] = ['mutual_fund', 'stock', 'fd', 'rd', 'ppf', 'epf', 'nps', 'gold', 'other'];

export function totalUnits(investment: Investment): number {
  return investment.lots.reduce((sum, lot) => sum + (lot.units ?? 0), 0);
}

/** Banks compound deposits every quarter. */
function compound(amount: number, ratePercent: number, from: Date, to: Date): number {
  const years = Math.max(0, (to.getTime() - from.getTime()) / DAY / 365);
  return amount * (1 + ratePercent / 400) ** (4 * years);
}

/** An RD's instalments, one a month from its start, up to `until` and its maturity. */
export function rdInstalments(investment: Investment, until: Date): { date: Date; amount: number }[] {
  const amount = investment.monthly?.amount ?? 0;
  if (!investment.startDate || amount <= 0) return [];
  const start = parseDay(investment.startDate);
  const end = investment.maturityDate ? parseDay(investment.maturityDate) : until;
  const last = until < end ? until : end;
  const instalments: { date: Date; amount: number }[] = [];
  for (let i = 0; i < 600; i++) {
    const date = addMonths(start, i, start.getDate());
    // The maturity date itself pays out rather than takes another instalment.
    if (date > last || (investment.maturityDate && date >= end)) break;
    instalments.push({ date, amount });
  }
  return instalments;
}

/** Money put in, less money taken out. */
export function investedAmount(investment: Investment, today = new Date()): number {
  if (investment.kind === 'rd') {
    return roundMoney(rdInstalments(investment, today).reduce((sum, i) => sum + i.amount, 0));
  }
  return roundMoney(investment.lots.reduce((sum, lot) => sum + lot.amount, 0));
}

/** What it is worth on `today`. */
export function currentValue(investment: Investment, today = new Date()): number {
  const { kind } = investment;
  if (kind === 'mutual_fund' || kind === 'stock') {
    const units = totalUnits(investment);
    return investment.price !== undefined && units > 0
      ? roundMoney(units * investment.price)
      : investedAmount(investment, today);
  }
  if (kind === 'fd' || kind === 'rd') {
    const rate = investment.rate ?? 0;
    const end = investment.maturityDate ? parseDay(investment.maturityDate) : today;
    const until = today < end ? today : end;
    const deposits =
      kind === 'rd'
        ? rdInstalments(investment, today)
        : investment.lots.map((lot) => ({ date: parseDay(lot.date), amount: lot.amount }));
    return roundMoney(deposits.reduce((sum, d) => sum + compound(d.amount, rate, d.date, until), 0));
  }
  if (investment.balance !== undefined) {
    // Without a date, the balance already includes everything.
    const since = investment.balanceDate;
    const added = since
      ? investment.lots.filter((lot) => lot.date > since).reduce((sum, lot) => sum + lot.amount, 0)
      : 0;
    return roundMoney(investment.balance + added);
  }
  return investedAmount(investment, today);
}

/** FD and RD: what it pays out at maturity. */
export function maturityValue(investment: Investment): number | undefined {
  if ((investment.kind !== 'fd' && investment.kind !== 'rd') || !investment.maturityDate) return undefined;
  return currentValue(investment, parseDay(investment.maturityDate));
}

type Flow = { date: Date; amount: number };

/** Annual return that makes these flows add up to zero (XIRR). Undefined when it can't be found. */
export function xirr(flows: Flow[]): number | undefined {
  if (flows.length < 2 || !flows.some((f) => f.amount > 0) || !flows.some((f) => f.amount < 0)) return undefined;
  const first = Math.min(...flows.map((f) => f.date.getTime()));
  const years = flows.map((f) => (f.date.getTime() - first) / DAY / 365);
  if (Math.max(...years) < 1 / 365) return undefined;
  const npv = (rate: number) => flows.reduce((sum, f, i) => sum + f.amount / (1 + rate) ** years[i]!, 0);
  // Bisection: slower than Newton's method, but it always lands.
  let low = -0.9999;
  let high = 100;
  let atLow = npv(low);
  if (atLow * npv(high) > 0) return undefined;
  for (let i = 0; i < 200; i++) {
    const mid = (low + high) / 2;
    const atMid = npv(mid);
    if (Math.abs(atMid) < 1e-7) return mid;
    if (atLow * atMid < 0) high = mid;
    else {
      low = mid;
      atLow = atMid;
    }
  }
  return (low + high) / 2;
}

function flowsOf(investment: Investment, today: Date): Flow[] {
  const outflows =
    investment.kind === 'rd'
      ? rdInstalments(investment, today).map((i) => ({ date: i.date, amount: -i.amount }))
      : investment.lots.map((lot) => ({ date: parseDay(lot.date), amount: -lot.amount }));
  return [...outflows, { date: today, amount: currentValue(investment, today) }];
}

export type Performance = {
  value: number;
  invested: number;
  gain: number;
  /** Gain as a share of what was put in */
  gainShare?: number;
  /** Yearly return taking the timing of each payment into account */
  annualReturn?: number;
};

/** A gain over a few days would look like a huge yearly return. */
const MIN_DAYS_FOR_RETURN = 30;

export function getPerformance(investments: Investment[], today = new Date()): Performance {
  const value = roundMoney(investments.reduce((sum, i) => sum + currentValue(i, today), 0));
  const invested = roundMoney(investments.reduce((sum, i) => sum + investedAmount(i, today), 0));
  const gain = roundMoney(value - invested);
  const flows = investments.flatMap((i) => {
    const own = flowsOf(i, today);
    const first = Math.min(...own.map((f) => f.date.getTime()));
    const recent = today.getTime() - first < MIN_DAYS_FOR_RETURN * DAY;
    const flat = Math.abs(currentValue(i, today) - investedAmount(i, today)) < 1;
    return recent && !flat ? [] : own;
  });
  return {
    value,
    invested,
    gain,
    gainShare: invested > 0 ? gain / invested : undefined,
    annualReturn: xirr(flows),
  };
}

/**
 * Brings monthly instalments that were recorded as transactions into the investment: a lot per
 * instalment, with units at the latest NAV for funds (marked estimated, since the statement may
 * differ a little). Lots of instalments that were deleted go too. Returns the same object when
 * nothing changed.
 */
export function recordInstalments(investment: Investment, transactions: Transaction[]): Investment {
  const ruleId = investment.monthly?.recurringRuleId;
  if (investment.kind === 'rd') return investment;
  const ids = new Set(transactions.map((t) => t.id));
  let lots = investment.lots.filter((lot) => !lot.transactionId || ids.has(lot.transactionId));
  let changed = lots.length !== investment.lots.length;
  if (ruleId) {
    const recorded = new Set(lots.map((lot) => lot.transactionId));
    const unitsKind = KIND_INFO[investment.kind].units;
    for (const tx of transactions) {
      if (tx.recurringRuleId !== ruleId || tx.type !== 'transfer' || recorded.has(tx.id)) continue;
      const amount = Math.abs(tx.amount);
      const lot: InvestmentLot = {
        id: `sip-${tx.id}`,
        date: toDay(new Date(tx.createdAt)),
        amount,
        transactionId: tx.id,
      };
      if (unitsKind && investment.price) {
        lot.units = Math.round((amount / investment.price) * 1000) / 1000;
        lot.estimated = true;
      }
      lots = [...lots, lot];
      changed = true;
    }
  }
  if (!changed) return investment;
  return { ...investment, lots: lots.sort((a, b) => a.date.localeCompare(b.date)) };
}

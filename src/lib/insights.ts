import type { AppSettings, Category, RecurringRule, Transaction } from '../store/types';
import { getUnpaidBills } from './bills';
import { dayOfMonth, daysInMonth, getMonthStart } from './month';
import { getNetExpense, getRefundedByExpense, roundMoney } from './refunds';
import { getCategoryParts } from './splits';

const DAY = 86_400_000;

/** Entries dated later today count as today, like everywhere else in the app. */
const endOfDay = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
/** Months compared against */
const USUAL_MONTHS = 3;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export type Forecast = {
  spent: number;
  /** Recurring payments still due this month */
  bills: number;
  /** Everyday spending expected per remaining day */
  perDay: number;
  daysLeft: number;
  total: number;
  /** From the earlier months, or only this month's pace so far */
  basedOnHistory: boolean;
};

/**
 * Spending by the end of the month: what is spent, the bills still due, and everyday spending
 * for the days left at the usual rate. The usual rate is the middle one of the last three months,
 * so one expensive month doesn't throw it.
 */
export function getForecast(
  input: { transactions: Transaction[]; recurringRules: RecurringRule[]; settings: AppSettings },
  now = new Date(),
): Forecast {
  const { transactions, recurringRules, settings } = input;
  const refunded = getRefundedByExpense(transactions);
  const start = getMonthStart(now);
  const everyday = (tx: Transaction) => tx.type === 'expense' && !tx.recurringRuleId;

  let spent = 0;
  let everydaySoFar = 0;
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const at = new Date(tx.createdAt);
    if (at < start || at >= endOfDay(now)) continue;
    const amount = getNetExpense(tx, refunded);
    spent += amount;
    if (everyday(tx)) everydaySoFar += amount;
  }

  const rates: number[] = [];
  for (let back = 1; back <= USUAL_MONTHS; back++) {
    const from = getMonthStart(now, -back);
    const to = getMonthStart(now, -back + 1);
    let total = 0;
    let any = false;
    for (const tx of transactions) {
      const at = new Date(tx.createdAt);
      if (at < from || at >= to || !everyday(tx)) continue;
      total += getNetExpense(tx, refunded);
      any = true;
    }
    if (any) rates.push(total / daysInMonth(from));
  }
  const basedOnHistory = rates.length > 0;
  const perDay = basedOnHistory ? median(rates) : everydaySoFar / dayOfMonth(now);
  const daysLeft = daysInMonth(now) - dayOfMonth(now);
  const bills = getUnpaidBills(recurringRules, transactions, settings, now);
  return {
    spent: roundMoney(spent),
    bills: roundMoney(bills),
    perDay: roundMoney(perDay),
    daysLeft,
    total: roundMoney(spent + bills + perDay * daysLeft),
    basedOnHistory,
  };
}

export type CategorySurge = {
  category: Category;
  soFar: number;
  /** Average spent in the earlier months by the same day */
  usual: number;
};

/**
 * Categories well above what is usually spent by this day of the month. Small amounts are left
 * out, so a ₹50 category going to ₹120 doesn't count.
 */
export function findCategorySurges(
  transactions: Transaction[],
  categories: Category[],
  now = new Date(),
): CategorySurge[] {
  const refunded = getRefundedByExpense(transactions);
  const day = dayOfMonth(now);
  const sums = Array.from({ length: USUAL_MONTHS + 1 }, () => new Map<string, number>());
  const monthTotals = new Array<number>(USUAL_MONTHS + 1).fill(0);
  const windows = sums.map((_, back) => {
    const from = getMonthStart(now, -back);
    return { from, through: back === 0 ? endOfDay(now) : new Date(from.getTime() + day * DAY), end: getMonthStart(now, -back + 1) };
  });
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const at = new Date(tx.createdAt);
    const net = getNetExpense(tx, refunded);
    windows.forEach((w, back) => {
      if (at >= w.from && at < w.end) monthTotals[back]! += net;
      if (at < w.from || at >= w.through) return;
      for (const part of getCategoryParts(tx, net)) {
        sums[back]!.set(part.categoryId, (sums[back]!.get(part.categoryId) ?? 0) + part.amount);
      }
    });
  }
  const earlier = monthTotals.slice(1).filter((total) => total > 0);
  if (earlier.length === 0) return [];
  const usualMonth = earlier.reduce((a, b) => a + b, 0) / earlier.length;
  const floor = usualMonth * 0.05;

  return categories
    .map((category) => {
      const soFar = sums[0]!.get(category.id) ?? 0;
      const usual = sums.slice(1).reduce((total, m) => total + (m.get(category.id) ?? 0), 0) / USUAL_MONTHS;
      return { category, soFar: roundMoney(soFar), usual: roundMoney(usual) };
    })
    .filter((s) => s.usual > 0 && s.soFar >= s.usual * 1.5 && s.soFar - s.usual >= floor)
    .sort((a, b) => b.soFar - b.usual - (a.soFar - a.usual))
    .slice(0, 3);
}

export type UnusualSpend = {
  tx: Transaction;
  amount: number;
  category: Category;
  /** The middle amount of earlier payments in the category */
  usual: number;
};

/**
 * Payments this month far bigger than usual for their category: three times the usual amount and
 * more than any of the half year before.
 */
export function findUnusualSpends(
  transactions: Transaction[],
  categories: Category[],
  now = new Date(),
  hidden: string[] = [],
): UnusualSpend[] {
  const refunded = getRefundedByExpense(transactions);
  const start = getMonthStart(now);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const found: UnusualSpend[] = [];
  for (const tx of transactions) {
    if (tx.type !== 'expense' || !tx.categoryId || hidden.includes(unusualKey(tx))) continue;
    const at = new Date(tx.createdAt);
    if (at < start || at >= endOfDay(now)) continue;
    const category = byId.get(tx.categoryId);
    const amount = getNetExpense(tx, refunded);
    if (!category || amount <= 0) continue;
    const since = at.getTime() - 180 * DAY;
    const earlier = transactions
      .filter((other) => {
        if (other.id === tx.id || other.type !== 'expense' || other.categoryId !== tx.categoryId) return false;
        const time = new Date(other.createdAt).getTime();
        return time < at.getTime() && time >= since;
      })
      .map((other) => getNetExpense(other, refunded))
      .filter((value) => value > 0);
    if (earlier.length < 5) continue;
    const usual = median(earlier);
    if (amount >= usual * 3 && amount > Math.max(...earlier)) {
      found.push({ tx, amount, category, usual: roundMoney(usual) });
    }
  }
  return found.sort((a, b) => b.tx.createdAt.localeCompare(a.tx.createdAt)).slice(0, 3);
}

/** For hiding one in settings.hiddenSuggestions */
export function unusualKey(tx: Transaction): string {
  return `unusual:${tx.id}`;
}

import type { RecurringCadence, RecurringRule, Transaction } from '../store/types';
import { computeNextRunAt, daysBetween } from './recurring';

const DAY = 86_400_000;

/** How regular payments look: days between them, and how many are needed to be sure. */
const PATTERNS: { cadence: RecurringCadence; interval: number; min: number; max: number; times: number }[] = [
  { cadence: 'weekly', interval: 1, min: 6, max: 8, times: 4 },
  { cadence: 'monthly', interval: 1, min: 26, max: 35, times: 3 },
  { cadence: 'monthly', interval: 3, min: 85, max: 97, times: 3 },
  { cadence: 'monthly', interval: 12, min: 355, max: 376, times: 2 },
];
/** Highest amount compared to the lowest. Groceries vary more than subscriptions. */
const STEADY = 1.3;
const CHECKED = 5;

export type RepeatCharge = {
  key: string;
  last: Transaction;
  times: number;
  cadence: RecurringCadence;
  interval: number;
  nextRunAt: string;
};

const clean = (name: string) => name.trim().toLowerCase();

function sameName(a: string, b: string): boolean {
  const [x, y] = [clean(a), clean(b)];
  return x.length > 2 && y.length > 2 && (x.includes(y) || y.includes(x));
}

/** Expenses that keep coming back but aren't set up as recurring yet. */
export function findRepeatCharges(
  transactions: Transaction[],
  rules: RecurringRule[],
  hidden: string[] = [],
  ignoreNames: string[] = [],
  now = new Date(),
): RepeatCharge[] {
  const skip = new Set(['', 'payment from sms', 'expense', ...ignoreNames.map(clean)]);
  const groups = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.recurringRuleId || tx.paidById) continue;
    const name = clean(tx.merchant);
    if (skip.has(name)) continue;
    groups.set(name, [...(groups.get(name) ?? []), tx]);
  }

  const found: RepeatCharge[] = [];
  for (const [name, all] of groups) {
    const key = `repeat:${name}`;
    if (hidden.includes(key) || rules.some((rule) => sameName(rule.name, name))) continue;
    const recent = [...all]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, CHECKED);
    const last = recent[0]!;
    const gaps = recent
      .slice(1)
      .map((tx, i) => daysBetween(new Date(recent[i]!.createdAt), new Date(tx.createdAt)));
    const amounts = recent.map((tx) => Math.abs(tx.amount));
    if (Math.max(...amounts) > Math.min(...amounts) * STEADY) continue;
    const pattern = PATTERNS.find(
      (p) => recent.length >= p.times && gaps.every((gap) => gap >= p.min && gap <= p.max),
    );
    // Stopped long ago
    if (!pattern || now.getTime() - new Date(last.createdAt).getTime() > pattern.max * 1.5 * DAY) {
      continue;
    }
    const { cadence, interval } = pattern;
    const next = computeNextRunAt(
      { cadence, interval, dayOfMonth: new Date(last.createdAt).getDate() } as RecurringRule,
      new Date(last.createdAt),
    );
    found.push({ key, last, times: all.length, cadence, interval, nextRunAt: next.toISOString() });
  }
  return found.sort((a, b) => Math.abs(b.last.amount) - Math.abs(a.last.amount));
}

export type PriceChange = { key: string; rule: RecurringRule; amount: number; paidAt: string };

/** Recurring payments whose latest charge was a different amount. */
export function findPriceChanges(
  transactions: Transaction[],
  rules: RecurringRule[],
  hidden: string[] = [],
  now = new Date(),
): PriceChange[] {
  return rules.flatMap((rule) => {
    if (!rule.active || rule.type !== 'expense') return [];
    const latest = transactions.find(
      (tx) =>
        tx.type === 'expense' &&
        !tx.paidById &&
        (tx.recurringRuleId ? tx.recurringRuleId === rule.id : sameName(tx.merchant, rule.name)),
    );
    if (!latest) return [];
    const days = (now.getTime() - new Date(latest.createdAt).getTime()) / DAY;
    const amount = Math.abs(latest.amount);
    const change = Math.abs(amount - rule.amount) / rule.amount;
    const key = `price:${rule.id}:${amount}`;
    if (days > 45 || change < 0.005 || change > 0.6 || hidden.includes(key)) return [];
    return [{ key, rule, amount, paidAt: latest.createdAt }];
  });
}

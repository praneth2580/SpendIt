import type { Budget, Transaction } from '../store/types';
import { computeBudgetSpent, getBudgetWindow } from './aggregates';

const MAX_PERIODS = 2000;

function toYmd(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Unspent money from earlier periods. Overspending isn't carried. */
export function getCarriedOver(
  budget: Budget,
  transactions: Transaction[],
  now = new Date(),
): number {
  if (!budget.rolloverEnabled || !budget.rolloverFrom) return 0;
  const current = getBudgetWindow(budget, now).start;
  let period = getBudgetWindow(budget, new Date(`${budget.rolloverFrom.date}T12:00:00`));
  let carried = budget.rolloverFrom.amount;
  for (let i = 0; i < MAX_PERIODS && period.start < current; i += 1) {
    const spent = computeBudgetSpent(budget, transactions, period.start);
    carried = Math.max(0, carried + budget.amount - spent);
    period = getBudgetWindow(budget, period.end);
  }
  return carried;
}

/** The budget for the period containing `now`, with what was carried into it. */
export function getBudgetLimit(budget: Budget, transactions: Transaction[], now = new Date()) {
  return budget.amount + getCarriedOver(budget, transactions, now);
}

function sameTerms(a: Budget, b: Budget): boolean {
  const terms = (x: Budget) =>
    JSON.stringify([
      x.amount, x.period, x.customDays, x.anchorDate, x.categoryIds, x.accountIds, x.includeTypes,
    ]);
  return terms(a) === terms(b);
}

/**
 * Sets where counting starts: the period in which rollover was switched on. When a budget
 * changes, what it had carried is kept as is, so a new amount doesn't rewrite the past.
 */
export function withRollover(
  next: Budget,
  previous: Budget | undefined,
  transactions: Transaction[],
  now = new Date(),
): Budget {
  if (!next.rolloverEnabled) return { ...next, rolloverFrom: undefined };
  const running = previous?.rolloverEnabled && previous.rolloverFrom ? previous : undefined;
  if (running && sameTerms(running, next)) return { ...next, rolloverFrom: running.rolloverFrom };
  return {
    ...next,
    rolloverFrom: {
      date: toYmd(getBudgetWindow(next, now).start),
      amount: running ? getCarriedOver(running, transactions, now) : 0,
    },
  };
}

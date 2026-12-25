import type {
  AppSettings,
  PendingRecurringInstance,
  RecurringRule,
  Transaction,
} from '../store/types';

import { isSalaryRule, SALARY_ICON } from './salary';

const MAX_MISSED_AUTO = 12;

export function addMonths(date: Date, months: number, day = date.getDate()): Date {
  const d = new Date(date);
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, maxDay));
  return d;
}

/** The intended day of the month for a rule saved before `dayOfMonth` existed. */
function inferDayOfMonth(rule: RecurringRule, nextRunAt: Date): number {
  const day = nextRunAt.getDate();
  const lastDay = new Date(nextRunAt.getFullYear(), nextRunAt.getMonth() + 1, 0).getDate();
  const startDay = Number(rule.startDate?.slice(8, 10));
  // On a month's last day, a later start day means a short month cut the date.
  return day === lastDay && startDay > day && startDay <= 31 ? startDay : day;
}

/** Keeps the intended day through edits, unless the next date itself was moved. */
export function dayOfMonthAfterEdit(
  rule: RecurringRule,
  previous: RecurringRule | undefined,
): number | undefined {
  if (rule.cadence !== 'monthly') return undefined;
  const next = new Date(rule.nextRunAt);
  if (
    previous?.dayOfMonth &&
    new Date(previous.nextRunAt).toDateString() === next.toDateString()
  ) {
    return previous.dayOfMonth;
  }
  return next.getDate();
}

export function computeNextRunAt(rule: RecurringRule, from: Date): Date {
  const interval = Math.max(1, Math.floor(rule.interval));
  const next = new Date(from);
  if (rule.cadence === 'daily') {
    next.setDate(next.getDate() + interval);
  } else if (rule.cadence === 'weekly') {
    next.setDate(next.getDate() + interval * 7);
  } else {
    return addMonths(next, interval, rule.dayOfMonth);
  }
  return next;
}

export function isRuleEnded(rule: RecurringRule, runAt: Date): boolean {
  if (!rule.endDate) return false;
  const end = new Date(`${rule.endDate}T23:59:59.999`);
  return runAt.getTime() > end.getTime();
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function daysBetween(a: Date, b: Date): number {
  const ms = Math.abs(startOfLocalDay(a).getTime() - startOfLocalDay(b).getTime());
  return Math.round(ms / (24 * 60 * 60 * 1000));
}

export function amountWithinTolerance(
  expected: number,
  actual: number,
  tolerancePercent: number,
): boolean {
  const exp = Math.abs(expected);
  const act = Math.abs(actual);
  if (exp === 0) return act === 0;
  const tolerance = Math.max(exp * (tolerancePercent / 100), 1);
  return Math.abs(exp - act) <= tolerance;
}

function transactionAmountForMatch(tx: Transaction): number {
  if (tx.type === 'transfer') return Math.abs(tx.amount);
  return Math.abs(tx.amount);
}

function accountsMatchRule(tx: Transaction, rule: RecurringRule): boolean {
  if (rule.type === 'transfer') {
    return (
      tx.type === 'transfer' &&
      tx.fromAccountId === rule.fromAccountId &&
      tx.toAccountId === rule.toAccountId
    );
  }
  if (tx.type !== rule.type) return false;
  if (tx.accountId === rule.accountId) return true;
  // The account of a payment read from a message is a guess, so go by the exact amount.
  return tx.id.startsWith('sms-') && Math.abs(Math.abs(tx.amount) - Math.abs(rule.amount)) < 0.005;
}

/**
 * How many days a payment may be from its due date. Kept under half the time between
 * payments, so one payment can never count for two due dates (a daily rule matches the
 * same day only).
 */
export function matchWindowDays(rule: RecurringRule, settings: AppSettings): number {
  const interval = Math.max(1, Math.floor(rule.interval));
  const daysPerCadence = { daily: 1, weekly: 7, monthly: 28 }[rule.cadence];
  const longest = Math.floor((interval * daysPerCadence - 1) / 2);
  return Math.min(settings.recurringMatchWindowDays ?? 1, longest);
}

export function findMatchingTransaction(
  rule: RecurringRule,
  transactions: Transaction[],
  dueAt: Date,
  settings: AppSettings,
  windowDays = matchWindowDays(rule, settings),
): Transaction | undefined {
  const tolerance = settings.recurringAmountTolerancePercent ?? 5;

  const candidates = transactions.filter((tx) => {
    if (tx.recurringRuleId) return false;
    if (tx.type !== rule.type) return false;
    if (!accountsMatchRule(tx, rule)) return false;
    const txDate = new Date(tx.createdAt);
    if (daysBetween(txDate, dueAt) > windowDays) return false;
    return amountWithinTolerance(rule.amount, transactionAmountForMatch(tx), tolerance);
  });

  if (candidates.length === 0) return undefined;

  candidates.sort((a, b) => {
    const da = Math.abs(new Date(a.createdAt).getTime() - dueAt.getTime());
    const db = Math.abs(new Date(b.createdAt).getTime() - dueAt.getTime());
    return da - db;
  });

  return candidates[0];
}

/** How far a payment read from a message may be from a due date: autopay often goes out early. */
function paymentWindowDays(rule: RecurringRule, settings: AppSettings): number {
  const interval = Math.max(1, Math.floor(rule.interval));
  const daysPerCadence = { daily: 1, weekly: 7, monthly: 28 }[rule.cadence];
  const longest = Math.floor((interval * daysPerCadence - 1) / 2);
  const usual = rule.cadence === 'monthly' ? 7 : rule.cadence === 'weekly' ? 2 : 0;
  return Math.max(matchWindowDays(rule, settings), Math.min(usual, longest));
}

/**
 * The recurring payment a payment from a message is, going by amount and date: an active rule
 * of the same kind whose next unpaid due date is close, with the amount within the tolerance.
 * The closest due date wins.
 */
export function findRuleForPayment(
  rules: RecurringRule[],
  payment: { type: 'expense' | 'income'; amount: number; at: Date },
  transactions: Transaction[],
  settings: AppSettings,
): { rule: RecurringRule; dueAt: Date } | undefined {
  const tolerance = settings.recurringAmountTolerancePercent ?? 5;
  let best: { rule: RecurringRule; dueAt: Date; distance: number } | undefined;
  for (const rule of rules) {
    if (!rule.active || rule.type !== payment.type) continue;
    if (!amountWithinTolerance(rule.amount, payment.amount, tolerance)) continue;
    const dueAt = new Date(rule.nextRunAt);
    if (Number.isNaN(dueAt.getTime()) || isRuleEnded(rule, dueAt)) continue;
    const distance = daysBetween(payment.at, dueAt);
    if (distance > paymentWindowDays(rule, settings)) continue;
    if (hasFulfilledRun(rule, transactions, dueAt, settings)) continue;
    if (!best || distance < best.distance) best = { rule, dueAt, distance };
  }
  return best && { rule: best.rule, dueAt: best.dueAt };
}

export function hasFulfilledRun(
  rule: RecurringRule,
  transactions: Transaction[],
  dueAt: Date,
  settings: AppSettings,
): boolean {
  const windowDays = matchWindowDays(rule, settings);
  const id = occurrenceId(rule, dueAt);
  return transactions.some((tx) => {
    // Still this payment, even if its date was edited later.
    if (tx.id === id) return true;
    if (tx.recurringRuleId !== rule.id) return false;
    return daysBetween(new Date(tx.createdAt), dueAt) <= windowDays;
  });
}

/**
 * One id per rule and due date. The app can check for due payments twice at once (on opening
 * and on resuming), and this makes both checks save the same payment instead of two.
 */
function occurrenceId(rule: RecurringRule, dueAt: Date): string {
  return `${rule.id}-${dueAt.getTime()}`;
}

export function buildTransactionFromRule(rule: RecurringRule, runAt: Date): Transaction {
  const createdAt = runAt.toISOString();
  if (rule.type === 'transfer') {
    return {
      id: occurrenceId(rule, runAt),
      merchant: rule.name.trim() || 'Transfer',
      createdAt,
      amount: Math.abs(rule.amount),
      icon: 'swap_horiz',
      iconColor: 'primary',
      type: 'transfer',
      fromAccountId: rule.fromAccountId,
      toAccountId: rule.toAccountId,
      recurringRuleId: rule.id,
    };
  }
  const salary = isSalaryRule(rule);
  return {
    id: occurrenceId(rule, runAt),
    merchant: rule.name.trim() || (rule.type === 'income' ? 'Income' : 'Expense'),
    createdAt,
    amount: rule.type === 'expense' ? -Math.abs(rule.amount) : Math.abs(rule.amount),
    icon: salary ? SALARY_ICON : rule.type === 'income' ? 'arrow_downward' : 'payments',
    salary: salary || undefined,
    iconColor: rule.type === 'income' ? 'secondary' : 'white',
    categoryId: rule.type === 'expense' ? rule.categoryId : undefined,
    accountId: rule.accountId,
    type: rule.type,
    recurringRuleId: rule.id,
  };
}

export function createPendingInstance(
  rule: RecurringRule,
  dueAt: Date,
  suggestedMatchId?: string,
): PendingRecurringInstance {
  return {
    id: occurrenceId(rule, dueAt),
    ruleId: rule.id,
    dueAt: dueAt.toISOString(),
    suggestedMatchId,
  };
}

export type RecurringProcessOutput = {
  transactions: Transaction[];
  recurringRules: RecurringRule[];
  pending: PendingRecurringInstance[];
  /** Transactions that were updated (linked) and need persisting */
  updatedTransactionIds: string[];
  /** New transactions to persist */
  newTransactions: Transaction[];
};

/**
 * Process due recurring rules against current transactions.
 * - auto: create missing instances (up to MAX_MISSED_AUTO per rule)
 * - smart: link matches, queue confirm for first unmatched due
 * - confirm: queue confirm for first unmatched due
 */
export function processRecurringRules(
  rules: RecurringRule[],
  transactions: Transaction[],
  settings: AppSettings,
  now = new Date(),
  /** Rule IDs already waiting in the approval queue — do not duplicate */
  queuedRuleIds: ReadonlySet<string> = new Set(),
): RecurringProcessOutput {
  const mode = settings.recurringApplyMode ?? 'smart';
  const pending: PendingRecurringInstance[] = [];
  const newTransactions: Transaction[] = [];
  const updatedTransactionIds: string[] = [];
  let txs = [...transactions];
  const nextRules = rules.map((r) => ({ ...r }));

  for (const rule of nextRules) {
    if (!rule.active) continue;

    let nextRunAt = new Date(rule.nextRunAt);
    if (Number.isNaN(nextRunAt.getTime())) continue;
    if (rule.cadence === 'monthly') rule.dayOfMonth ??= inferDayOfMonth(rule, nextRunAt);

    let autoCreated = 0;

    while (nextRunAt.getTime() <= now.getTime()) {
      if (isRuleEnded(rule, nextRunAt)) {
        rule.active = false;
        break;
      }

      if (hasFulfilledRun(rule, txs, nextRunAt, settings)) {
        nextRunAt = computeNextRunAt(rule, nextRunAt);
        continue;
      }

      const match = findMatchingTransaction(rule, txs, nextRunAt, settings);
      if (match) {
        const linked = { ...match, recurringRuleId: rule.id };
        txs = txs.map((t) => (t.id === match.id ? linked : t));
        updatedTransactionIds.push(match.id);
        nextRunAt = computeNextRunAt(rule, nextRunAt);
        continue;
      }

      if (mode === 'auto') {
        if (autoCreated >= MAX_MISSED_AUTO) break;
        const created = buildTransactionFromRule(rule, nextRunAt);
        newTransactions.push(created);
        txs = [created, ...txs];
        autoCreated += 1;
        nextRunAt = computeNextRunAt(rule, nextRunAt);
        continue;
      }

      if (queuedRuleIds.has(rule.id)) {
        break;
      }

      pending.push(createPendingInstance(rule, nextRunAt));
      break;
    }

    rule.nextRunAt = nextRunAt.toISOString();
  }

  return {
    transactions: txs,
    recurringRules: nextRules,
    pending,
    updatedTransactionIds,
    newTransactions,
  };
}

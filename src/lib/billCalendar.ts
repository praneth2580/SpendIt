import type { AppSettings, Loan, RecurringRule, Transaction } from '../store/types';
import { getLoanStatus, loanSchedule, parseDay } from './loans';
import { computeNextRunAt, daysBetween, hasFulfilledRun, isRuleEnded } from './recurring';

/** More than a daily payment needs over a few months. */
const MAX_STEPS = 400;

export type BillKind = 'recurring' | 'card' | 'loan';

export type Bill = {
  /** Unique, and the same each time it is worked out */
  key: string;
  date: Date;
  name: string;
  amount: number;
  kind: BillKind;
  type: 'expense' | 'income' | 'transfer';
  paid: boolean;
  /** Page that shows it */
  to: string;
};

export type BillInput = {
  recurringRules: RecurringRule[];
  transactions: Transaction[];
  settings: AppSettings;
  loans: Loan[];
};

/** Recurring payments, card bills and EMIs due from `start` until before `end`. */
export function getBills(input: BillInput, start: Date, end: Date, now = new Date()): Bill[] {
  const { recurringRules, transactions, settings, loans } = input;
  const bills: Bill[] = [];
  const inRange = (date: Date) => date >= start && date < end;

  for (const rule of recurringRules) {
    // Payments already recorded, even for a rule that was turned off since.
    for (const tx of transactions) {
      if (tx.recurringRuleId !== rule.id) continue;
      const date = new Date(tx.createdAt);
      if (!inRange(date)) continue;
      bills.push({
        key: `paid-${tx.id}`,
        date,
        name: rule.name,
        amount: Math.abs(tx.amount),
        kind: 'recurring',
        type: rule.type,
        paid: true,
        to: `/transactions/${tx.id}`,
      });
    }
    if (!rule.active) continue;
    let due = new Date(rule.nextRunAt);
    for (let step = 0; step < MAX_STEPS && due < end && !isRuleEnded(rule, due); step++) {
      if (due >= start && !hasFulfilledRun(rule, transactions, due, settings)) {
        bills.push({
          key: `rule-${rule.id}-${due.getTime()}`,
          date: due,
          name: rule.name,
          amount: rule.amount,
          kind: 'recurring',
          type: rule.type,
          paid: false,
          to: '/settings/recurring',
        });
      }
      due = computeNextRunAt(rule, due);
    }
  }

  for (const bill of settings.cardBills ?? []) {
    const date = parseDay(bill.dueOn);
    if (!inRange(date)) continue;
    bills.push({
      key: `card-${bill.id}-${bill.dueOn}`,
      date,
      name: `${bill.name} bill`,
      amount: bill.amount,
      kind: 'card',
      type: 'expense',
      paid: Boolean(bill.paid),
      to: '/',
    });
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (const loan of loans) {
    const rule = recurringRules.find((r) => r.id === loan.recurringRuleId);
    const paid = getLoanStatus(loan, now).paid;
    for (const payment of loanSchedule(loan)) {
      if (payment.date >= end) break;
      if (!inRange(payment.date)) continue;
      // Its recurring payment shows what is due, and EMIs it recorded. Earlier ones were paid
      // before the loan was added, so they show from the loan.
      if (
        rule &&
        (payment.date >= today ||
          transactions.some(
            (tx) => tx.recurringRuleId === rule.id && daysBetween(new Date(tx.createdAt), payment.date) <= 7,
          ))
      ) {
        continue;
      }
      bills.push({
        key: `loan-${loan.id}-${payment.number}`,
        date: payment.date,
        name: `${loan.name} EMI`,
        amount: payment.amount,
        kind: 'loan',
        type: 'expense',
        paid: payment.number <= paid,
        to: '/loans',
      });
    }
  }

  return bills.sort((a, b) => a.date.getTime() - b.date.getTime() || a.name.localeCompare(b.name));
}

/** Unpaid money going out in the next `days` days, including anything overdue this month. */
export function getUpcomingBills(input: BillInput, days: number, now = new Date()): Bill[] {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days + 1);
  return getBills(input, start, end, now).filter((bill) => !bill.paid && bill.type !== 'income');
}

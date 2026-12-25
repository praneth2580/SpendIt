import type { RecurringRule, Transaction } from '../store/types';
import { getLinkedRefundTotal, roundMoney } from './refunds';

/** How banks and employers word it: "SALARY FOR DEC", "NEFT CR-…-SAL", "payroll". */
const SALARY_TEXT = /\b(?:salary|sal|payroll|wages|stipend)\b/i;
/** Names people give it */
const SALARY_NAME = /\b(?:salary|payroll|wages|stipend|paycheck)\b/i;

export const SALARY_ICON = 'work';

export function isSalaryText(text: string): boolean {
  return SALARY_TEXT.test(text);
}

export function isSalaryRule(rule: RecurringRule): boolean {
  return rule.type === 'income' && SALARY_NAME.test(rule.name);
}

/** Marked as salary, or named like it before salary could be marked. */
export function isSalary(tx: Transaction): boolean {
  return tx.type === 'income' && (Boolean(tx.salary) || SALARY_NAME.test(tx.merchant));
}

export type SalarySummary = {
  total: number;
  /** The most recent salary payment in the range */
  last?: Transaction;
};

export function getSalary(transactions: Transaction[], start: Date, end: Date): SalarySummary {
  let total = 0;
  let last: Transaction | undefined;
  for (const tx of transactions) {
    if (!isSalary(tx)) continue;
    const at = new Date(tx.createdAt);
    if (at < start || at >= end) continue;
    total += tx.amount - getLinkedRefundTotal(tx);
    if (!last || tx.createdAt > last.createdAt) last = tx;
  }
  return { total: roundMoney(total), last };
}

/** The next salary a recurring rule expects. */
export function nextSalary(rules: RecurringRule[]): RecurringRule | undefined {
  return rules
    .filter((r) => r.active && isSalaryRule(r))
    .sort((a, b) => a.nextRunAt.localeCompare(b.nextRunAt))[0];
}

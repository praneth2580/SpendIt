import type { AppSettings, Budget, RecurringRule, Transaction } from '../store/types';
import { transactionMatchesBudget } from './aggregates';
import {
  buildTransactionFromRule,
  computeNextRunAt,
  findMatchingTransaction,
  hasFulfilledRun,
  isRuleEnded,
} from './recurring';

/** More than a daily payment needs, in case the next date is months behind. */
const MAX_STEPS = 1000;

/** Total of the recurring payments due in `month` that haven't been recorded yet. */
export function getUnpaidBills(
  rules: RecurringRule[],
  transactions: Transaction[],
  settings: AppSettings,
  month: Date,
  budget?: Budget,
): number {
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  let total = 0;

  for (const rule of rules) {
    if (!rule.active || rule.type === 'income') continue;
    let dueAt = new Date(rule.nextRunAt);
    for (let step = 0; step < MAX_STEPS && dueAt < end; step += 1) {
      if (isRuleEnded(rule, dueAt)) break;
      const payment = buildTransactionFromRule(rule, dueAt);
      const counts = budget
        ? transactionMatchesBudget(payment, budget)
        : payment.type === 'expense';
      if (!counts) break;
      if (
        dueAt >= start &&
        !hasFulfilledRun(rule, transactions, dueAt, settings) &&
        !findMatchingTransaction(rule, transactions, dueAt, settings)
      ) {
        total += Math.abs(rule.amount);
      }
      dueAt = computeNextRunAt(rule, dueAt);
    }
  }
  return total;
}

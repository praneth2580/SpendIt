import type { Budget, Transaction } from '../store/types';
import { findOverallMonthlyBudget, getDailySpend, sumDays } from './aggregates';
import { getCurrencySymbol } from './format';

/** What the Android home screen widget needs to work out today's amount by itself. */
export type BudgetWidgetData = {
  /** 0 when there is no monthly budget */
  limit: number;
  spent: number;
  /** Month `spent` belongs to, e.g. "2026-12" */
  month: string;
  symbol: string;
};

export function getBudgetWidgetData(
  transactions: Transaction[],
  budgets: Budget[],
  monthlyBudget: number,
  currency: string,
  now = new Date(),
): BudgetWidgetData {
  const overall = findOverallMonthlyBudget(budgets);
  return {
    limit: overall?.amount ?? monthlyBudget,
    spent: sumDays(getDailySpend(transactions, now, overall)),
    month: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
    symbol: getCurrencySymbol(currency),
  };
}

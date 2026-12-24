import { findOverallMonthlyBudget } from './aggregates';
import { getUnpaidBills } from './bills';
import { getCurrencySymbol } from './format';
import { getMonthEnd, getMonthStart } from './month';
import { getMonthPlan, type MonthPlanInput } from './monthPlan';

/** What the Android home screen widget needs to work out today's amount by itself. */
export type BudgetWidgetData = {
  /** Day of the month on which a budget month starts */
  startDay: number;
  /** Month in which the budget month started, e.g. "2026-12" */
  month: string;
  /** 0 when there is no monthly budget */
  limit: number;
  spent: number;
  bills: number;
  /** Used if the month changes before the app is opened again */
  nextMonth: string;
  nextLimit: number;
  nextBills: number;
  rollover: boolean;
  symbol: string;
};

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function getBudgetWidgetData(app: MonthPlanInput, now = new Date()): BudgetWidgetData {
  const { limit, spent, bills, carried } = getMonthPlan(app, now);
  const budget = findOverallMonthlyBudget(app.budgets);
  const start = getMonthStart(now);
  const next = getMonthEnd(now);
  return {
    startDay: start.getDate(),
    month: monthKey(start),
    limit,
    spent,
    bills,
    nextMonth: monthKey(next),
    nextLimit: limit - carried,
    nextBills: getUnpaidBills(app.recurringRules, app.transactions, app.settings, next, budget),
    rollover: Boolean(budget?.rolloverEnabled),
    symbol: getCurrencySymbol(app.settings.currency),
  };
}

import type { AppDataState } from '../store/types';
import { findOverallMonthlyBudget, getDailySpend, sumDays } from './aggregates';
import { dayOfMonth, daysInMonth } from './month';
import { getUnpaidBills } from './bills';
import { getCarriedOver } from './rollover';

export type MonthPlan = {
  /** Including what was carried over. 0 when there is no monthly budget. */
  limit: number;
  carried: number;
  spent: number;
  /** Unpaid recurring payments due this month */
  bills: number;
  left: number;
  /** Left once the bills are paid. Negative when they cost more than that. */
  free: number;
  daysLeft: number;
  perDay: number;
};

export type MonthPlanInput = Pick<
  AppDataState,
  'transactions' | 'budgets' | 'recurringRules' | 'settings' | 'user'
>;

/** Works out what can be spent per day. The widget repeats this in BudgetSnapshot.java. */
export function getMonthPlan(app: MonthPlanInput, now = new Date()): MonthPlan {
  const { transactions, budgets, recurringRules, settings, user } = app;
  const budget = findOverallMonthlyBudget(budgets);
  const carried = budget ? getCarriedOver(budget, transactions, now) : 0;
  const limit = (budget?.amount ?? user.monthlyBudget) + carried;
  const spent = sumDays(getDailySpend(transactions, now, budget));
  const bills = getUnpaidBills(recurringRules, transactions, settings, now, budget);
  const left = limit - spent;
  const free = left - bills;
  const daysLeft = daysInMonth(now) - dayOfMonth(now) + 1;
  return {
    limit,
    carried,
    spent,
    bills,
    left,
    free,
    daysLeft,
    perDay: Math.floor(Math.max(0, free) / daysLeft),
  };
}

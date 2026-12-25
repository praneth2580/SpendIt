import type { Transaction } from '../store/types';
import { findOverallMonthlyBudget } from './aggregates';
import { getUpcomingBills, type BillInput } from './billCalendar';
import { getUnpaidBills } from './bills';
import { getCurrencySymbol } from './format';
import { getMonthEnd, getMonthStart } from './month';
import { toDay } from './loans';
import { getMonthPlan, type MonthPlanInput } from './monthPlan';
import { getNetExpense, getRefundedByExpense } from './refunds';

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

/** For the "Spent today" widget, which adds payments from messages until the app opens. */
export type TodayWidgetData = {
  /** yyyy-mm-dd, so the widget starts again from zero the next day */
  day: string;
  spent: number;
  count: number;
};

export function getTodayWidgetData(transactions: Transaction[], now = new Date()): TodayWidgetData {
  const refunded = getRefundedByExpense(transactions);
  const today = toDay(now);
  let spent = 0;
  let count = 0;
  for (const tx of transactions) {
    if (tx.type !== 'expense' || toDay(new Date(tx.createdAt)) !== today) continue;
    spent += getNetExpense(tx, refunded);
    count += 1;
  }
  return { day: today, spent: Math.round(spent * 100) / 100, count };
}

/** Bills sent to the widget. It shows the first few that aren't past yet. */
const WIDGET_BILLS = 10;
const WIDGET_DAYS = 30;

export type WidgetBill = {
  name: string;
  amount: number;
  /** yyyy-mm-dd */
  due: string;
  /** Was already late when sent, so it stays until paid */
  overdue: boolean;
};

export function getBillsWidgetData(input: BillInput, now = new Date()): WidgetBill[] {
  const today = toDay(now);
  return getUpcomingBills(input, WIDGET_DAYS, now)
    .slice(0, WIDGET_BILLS)
    .map((bill) => ({
      name: bill.name,
      amount: bill.amount,
      due: toDay(bill.date),
      overdue: toDay(bill.date) < today,
    }));
}

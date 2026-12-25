import type { Account, Budget, Category, Transaction } from '../store/types';
import { computeBudgetSpent, syncAccountBalances, computeTotalNetWorthFromAccounts } from './aggregates';
import { daysInMonth, dayOfMonth, getMonthEnd, getMonthStart } from './month';
import { getLinkedRefundTotal, getNetExpense, getRefundedByExpense, roundMoney } from './refunds';
import { getBudgetLimit } from './rollover';
import { getCategoryParts } from './splits';
import { summarizeTags, type TagSummary } from './tags';

const DAY = 86_400_000;
/** A merchant counts as new when it wasn't paid in this long before the month. */
const NEW_MERCHANT_DAYS = 180;
const LIST_SIZE = 5;
/** Names given when nothing better was known, which say nothing about where the money went. */
const PLACEHOLDER_NAMES = ['expense', 'income', 'payment from sms', 'transfer'];

export type RangeTotals = {
  income: number;
  spent: number;
  /** Spending per category id, splits shared out */
  byCategory: Map<string, number>;
  /** Expenses counted */
  count: number;
};

const inRange = (tx: Transaction, start: Date, end: Date) => {
  const at = new Date(tx.createdAt);
  return at >= start && at < end;
};

/** Spending after refunds and income without the refunds in it, like the rest of the app. */
export function getRangeTotals(
  transactions: Transaction[],
  start: Date,
  end: Date,
  refunded = getRefundedByExpense(transactions),
): RangeTotals {
  const totals: RangeTotals = { income: 0, spent: 0, byCategory: new Map(), count: 0 };
  for (const tx of transactions) {
    if (!inRange(tx, start, end)) continue;
    if (tx.type === 'income') {
      totals.income += tx.amount - getLinkedRefundTotal(tx);
    } else if (tx.type === 'expense') {
      const net = getNetExpense(tx, refunded);
      totals.spent += net;
      totals.count += 1;
      for (const part of getCategoryParts(tx, net)) {
        totals.byCategory.set(part.categoryId, (totals.byCategory.get(part.categoryId) ?? 0) + part.amount);
      }
    }
  }
  totals.income = roundMoney(totals.income);
  totals.spent = roundMoney(totals.spent);
  return totals;
}

export const merchantKey = (name: string) => name.trim().toLowerCase();

export type MerchantTotal = { key: string; name: string; spent: number; count: number };

/** Spending per merchant name, biggest first. Placeholder and category names are left out. */
export function getMerchantTotals(
  transactions: Transaction[],
  start: Date,
  end: Date,
  categories: Category[],
  refunded = getRefundedByExpense(transactions),
): MerchantTotal[] {
  const skip = new Set([...PLACEHOLDER_NAMES, ...categories.map((c) => merchantKey(c.name))]);
  const byKey = new Map<string, MerchantTotal>();
  const latest = new Map<string, string>();
  for (const tx of transactions) {
    if (tx.type !== 'expense' || !inRange(tx, start, end)) continue;
    const key = merchantKey(tx.merchant);
    if (!key || skip.has(key)) continue;
    const total = byKey.get(key) ?? { key, name: tx.merchant.trim(), spent: 0, count: 0 };
    total.spent += getNetExpense(tx, refunded);
    total.count += 1;
    // The latest spelling wins.
    if (tx.createdAt >= (latest.get(key) ?? '')) {
      total.name = tx.merchant.trim();
      latest.set(key, tx.createdAt);
    }
    byKey.set(key, total);
  }
  return [...byKey.values()]
    .map((total) => ({ ...total, spent: roundMoney(total.spent) }))
    .filter((m) => m.spent > 0)
    .sort((a, b) => b.spent - a.spent);
}

export type CategoryRow = {
  category: Category;
  spent: number;
  previous: number;
  /** Average of the three months before */
  usual: number;
};

export type BudgetResult = { budget: Budget; spent: number; limit: number };

export type MonthReport = {
  start: Date;
  end: Date;
  /** The month isn't over, so figures are so far */
  current: boolean;
  income: number;
  spent: number;
  saved: number;
  /** Share of income kept, or undefined without income */
  savingsRate?: number;
  previous: { income: number; spent: number };
  usualSpent: number;
  /**
   * What the comparisons use: the same number of days into the earlier months while this one is
   * running, or whole months once it is over.
   */
  compare: { previous: number; usual: number };
  categories: CategoryRow[];
  biggest: { tx: Transaction; amount: number }[];
  merchants: MerchantTotal[];
  newMerchants: MerchantTotal[];
  budgets: BudgetResult[];
  tags: TagSummary[];
  /** Days counted: the whole month, or up to today */
  days: number;
  perDay: number;
  noSpendDays: number;
  /** 0 = Monday */
  busiestWeekday?: number;
  count: number;
};

export function getMonthReport(
  input: { transactions: Transaction[]; categories: Category[]; budgets: Budget[] },
  month: Date,
  now = new Date(),
): MonthReport {
  const { transactions, categories, budgets } = input;
  const refunded = getRefundedByExpense(transactions);
  const start = getMonthStart(month);
  const end = getMonthEnd(month);
  const current = now >= start && now < end;
  const totals = getRangeTotals(transactions, start, end, refunded);
  const previous = getRangeTotals(transactions, getMonthStart(start, -1), start, refunded);
  const usualMonths = [1, 2, 3].map((back) =>
    getRangeTotals(transactions, getMonthStart(start, -back), getMonthStart(start, -back + 1), refunded),
  );
  const usualOf = (pick: (t: RangeTotals) => number) =>
    roundMoney(usualMonths.reduce((sum, t) => sum + pick(t), 0) / usualMonths.length);
  const elapsed = dayOfMonth(now);
  const spentInFirstDays = (back: number) => {
    const from = getMonthStart(start, -back);
    return getRangeTotals(transactions, from, new Date(from.getTime() + elapsed * DAY), refunded).spent;
  };

  const categoryRows = categories
    .map((category) => ({
      category,
      spent: roundMoney(totals.byCategory.get(category.id) ?? 0),
      previous: roundMoney(previous.byCategory.get(category.id) ?? 0),
      usual: usualOf((t) => t.byCategory.get(category.id) ?? 0),
    }))
    .filter((row) => row.spent > 0 || row.previous > 0)
    .sort((a, b) => b.spent - a.spent || b.previous - a.previous);

  const expenses = transactions.filter((tx) => tx.type === 'expense' && inRange(tx, start, end));
  const biggest = expenses
    .map((tx) => ({ tx, amount: getNetExpense(tx, refunded) }))
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, LIST_SIZE);

  const merchants = getMerchantTotals(transactions, start, end, categories, refunded);
  const seenBefore = new Set(
    getMerchantTotals(transactions, new Date(start.getTime() - NEW_MERCHANT_DAYS * DAY), start, categories, refunded).map(
      (m) => m.key,
    ),
  );
  // Without any earlier spending, everything would look new.
  const hasHistory = transactions.some((tx) => tx.type === 'expense' && new Date(tx.createdAt) < start);
  const newMerchants = hasHistory ? merchants.filter((m) => !seenBefore.has(m.key)).slice(0, LIST_SIZE) : [];

  const reference = current ? now : new Date(end.getTime() - 1);
  const budgetResults = budgets
    .filter((b) => b.active && b.period === 'monthly')
    .map((budget) => ({
      budget,
      spent: computeBudgetSpent(budget, transactions, reference),
      limit: getBudgetLimit(budget, transactions, reference),
    }));

  const days = current ? dayOfMonth(now) : daysInMonth(start);
  const daily = new Array<number>(days).fill(0);
  const weekdays = new Array<number>(7).fill(0);
  for (const tx of expenses) {
    const at = new Date(tx.createdAt);
    const index = dayOfMonth(at) - 1;
    const amount = getNetExpense(tx, refunded);
    if (index < days) daily[index]! += amount;
    weekdays[(at.getDay() + 6) % 7]! += amount;
  }
  const busiest = weekdays.indexOf(Math.max(...weekdays));

  return {
    start,
    end,
    current,
    income: totals.income,
    spent: totals.spent,
    saved: roundMoney(totals.income - totals.spent),
    savingsRate: totals.income > 0 ? (totals.income - totals.spent) / totals.income : undefined,
    previous: { income: previous.income, spent: previous.spent },
    usualSpent: usualOf((t) => t.spent),
    compare: current
      ? {
          previous: spentInFirstDays(1),
          usual: roundMoney((spentInFirstDays(1) + spentInFirstDays(2) + spentInFirstDays(3)) / 3),
        }
      : { previous: previous.spent, usual: usualOf((t) => t.spent) },
    categories: categoryRows,
    biggest,
    merchants: merchants.slice(0, LIST_SIZE),
    newMerchants,
    budgets: budgetResults,
    tags: summarizeTags(expenses),
    days,
    perDay: days > 0 ? roundMoney(totals.spent / days) : 0,
    noSpendDays: daily.filter((value) => value === 0).length,
    busiestWeekday: totals.spent > 0 ? busiest : undefined,
    count: totals.count,
  };
}

export type MonthTrend = {
  start: Date;
  income: number;
  spent: number;
  saved: number;
  byCategory: Map<string, number>;
};

/** The last `months` months, oldest first, this month included. */
export function getMonthlyTrend(transactions: Transaction[], months: number, now = new Date()): MonthTrend[] {
  const refunded = getRefundedByExpense(transactions);
  return Array.from({ length: months }, (_, i) => {
    const start = getMonthStart(now, i - months + 1);
    const totals = getRangeTotals(transactions, start, getMonthEnd(start), refunded);
    return {
      start,
      income: totals.income,
      spent: totals.spent,
      saved: roundMoney(totals.income - totals.spent),
      byCategory: totals.byCategory,
    };
  });
}

/** Net worth at the end of each of the last `months` months (today for this one), oldest first. */
export function getNetWorthHistory(
  accounts: Account[],
  transactions: Transaction[],
  months: number,
  now = new Date(),
): { start: Date; value: number }[] {
  const fresh = accounts.map((account) => ({ ...account, balance: account.startingBalance }));
  return Array.from({ length: months }, (_, i) => {
    const start = getMonthStart(now, i - months + 1);
    const end = getMonthEnd(start);
    const until = end > now ? now : end;
    const before = transactions.filter((tx) => new Date(tx.createdAt) < until);
    return {
      start,
      value: roundMoney(computeTotalNetWorthFromAccounts(syncAccountBalances(fresh, before))),
    };
  });
}

export const PARTS_OF_DAY = [
  { label: 'Morning', from: 5, to: 12 },
  { label: 'Afternoon', from: 12, to: 17 },
  { label: 'Evening', from: 17, to: 22 },
  { label: 'Night', from: 22, to: 29 },
] as const;

export type SpendingPattern = {
  /** Average per day, Monday first */
  weekdays: number[];
  /** Totals in the order of PARTS_OF_DAY */
  partsOfDay: number[];
  total: number;
};

/**
 * When money is spent, over the last `days` days. Recurring payments are left out: their time
 * is when the app recorded them, not when anyone chose to spend.
 */
export function getSpendingPattern(transactions: Transaction[], days = 90, now = new Date()): SpendingPattern {
  const refunded = getRefundedByExpense(transactions);
  const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1);
  const weekdayTotals = new Array<number>(7).fill(0);
  const weekdayCount = new Array<number>(7).fill(0);
  const partsOfDay = new Array<number>(PARTS_OF_DAY.length).fill(0);
  for (let day = new Date(since); day <= now; day.setDate(day.getDate() + 1)) {
    weekdayCount[(day.getDay() + 6) % 7]! += 1;
  }
  let total = 0;
  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.recurringRuleId) continue;
    const at = new Date(tx.createdAt);
    if (at < since || at > now) continue;
    const amount = getNetExpense(tx, refunded);
    total += amount;
    weekdayTotals[(at.getDay() + 6) % 7]! += amount;
    const hour = at.getHours() < 5 ? at.getHours() + 24 : at.getHours();
    const part = PARTS_OF_DAY.findIndex((p) => hour >= p.from && hour < p.to);
    partsOfDay[part]! += amount;
  }
  return {
    weekdays: weekdayTotals.map((sum, i) => (weekdayCount[i] ? roundMoney(sum / weekdayCount[i]!) : 0)),
    partsOfDay: partsOfDay.map(roundMoney),
    total: roundMoney(total),
  };
}

export type YearReview = {
  year: number;
  income: number;
  spent: number;
  saved: number;
  count: number;
  /** Spending per calendar month, January first */
  months: number[];
  topMonth?: number;
  categories: { category: Category; spent: number; previous: number }[];
  merchants: MerchantTotal[];
  biggest?: { tx: Transaction; amount: number };
  tags: TagSummary[];
  noSpendDays: number;
  /** Days counted, up to today in the current year */
  days: number;
  /** Months counted: up to this one in the current year */
  monthsCounted: number;
  /** Months of the year before with any transaction, so partial years compare fairly */
  previousMonths: number;
};

/** A calendar year, January to December, whatever day the budget month starts. */
export function getYearReview(
  input: { transactions: Transaction[]; categories: Category[] },
  year: number,
  now = new Date(),
): YearReview {
  const { transactions, categories } = input;
  const refunded = getRefundedByExpense(transactions);
  const start = new Date(year, 0, 1);
  const end = new Date(year + 1, 0, 1);
  const totals = getRangeTotals(transactions, start, end, refunded);
  const previous = getRangeTotals(transactions, new Date(year - 1, 0, 1), start, refunded);
  const expenses = transactions.filter((tx) => tx.type === 'expense' && inRange(tx, start, end));

  const months = new Array<number>(12).fill(0);
  const spendDays = new Set<string>();
  let biggest: YearReview['biggest'];
  for (const tx of expenses) {
    const at = new Date(tx.createdAt);
    const amount = getNetExpense(tx, refunded);
    months[at.getMonth()]! += amount;
    if (amount > 0) spendDays.add(at.toDateString());
    if (!biggest || amount > biggest.amount) biggest = { tx, amount };
  }
  const previousMonths = new Set(
    transactions
      .map((tx) => new Date(tx.createdAt))
      .filter((date) => date.getFullYear() === year - 1)
      .map((date) => date.getMonth()),
  ).size;
  const last = end > now ? now : new Date(end.getTime() - 1);
  const days = Math.max(0, Math.round((new Date(last.getFullYear(), last.getMonth(), last.getDate()).getTime() - start.getTime()) / DAY) + 1);
  const top = months.indexOf(Math.max(...months));

  return {
    year,
    income: totals.income,
    spent: totals.spent,
    saved: roundMoney(totals.income - totals.spent),
    count: totals.count,
    months: months.map(roundMoney),
    topMonth: totals.spent > 0 ? top : undefined,
    categories: categories
      .map((category) => ({
        category,
        spent: roundMoney(totals.byCategory.get(category.id) ?? 0),
        previous: roundMoney(previous.byCategory.get(category.id) ?? 0),
      }))
      .filter((row) => row.spent > 0)
      .sort((a, b) => b.spent - a.spent)
      .slice(0, LIST_SIZE),
    merchants: getMerchantTotals(transactions, start, end, categories, refunded).slice(0, LIST_SIZE),
    biggest: biggest && biggest.amount > 0 ? biggest : undefined,
    tags: summarizeTags(expenses).sort((a, b) => b.spent - a.spent).slice(0, LIST_SIZE),
    noSpendDays: Math.max(0, days - spendDays.size),
    days,
    monthsCounted: end > now ? now.getMonth() + 1 : 12,
    previousMonths,
  };
}

/** Years with any transaction, newest first. */
export function getYearsWithData(transactions: Transaction[]): number[] {
  return [...new Set(transactions.map((tx) => new Date(tx.createdAt).getFullYear()))].sort((a, b) => b - a);
}

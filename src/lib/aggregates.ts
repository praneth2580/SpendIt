import type { Account, Budget, Category, Transaction } from '../store/types';
import { getLinkedRefundTotal, getNetExpense, getRefundedByExpense } from './refunds';

function isCurrentMonth(isoDate: string, referenceDate: Date): boolean {
  const date = new Date(isoDate);
  return (
    date.getFullYear() === referenceDate.getFullYear() &&
    date.getMonth() === referenceDate.getMonth()
  );
}

function isPreviousMonth(isoDate: string, referenceDate: Date): boolean {
  const date = new Date(isoDate);
  const previousMonth = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() - 1,
    1,
  );
  return (
    date.getFullYear() === previousMonth.getFullYear() &&
    date.getMonth() === previousMonth.getMonth()
  );
}

/** Refunds reduce spending in the month of the original expense. */
export function computeMonthlySpent(
  transactions: Transaction[],
  referenceDate = new Date(),
): number {
  const refunded = getRefundedByExpense(transactions);
  return transactions
    .filter(
      (transaction) =>
        transaction.type === 'expense' &&
        isCurrentMonth(transaction.createdAt, referenceDate),
    )
    .reduce((sum, transaction) => sum + getNetExpense(transaction, refunded), 0);
}

/** Income excluding the parts linked as refunds. */
export function computeMonthlyIncome(
  transactions: Transaction[],
  referenceDate = new Date(),
): number {
  return transactions
    .filter(
      (transaction) =>
        transaction.type === 'income' &&
        isCurrentMonth(transaction.createdAt, referenceDate),
    )
    .reduce(
      (sum, transaction) => sum + transaction.amount - getLinkedRefundTotal(transaction),
      0,
    );
}

export function computeTotalNetWorth(
  transactions: Transaction[],
  startingNetWorth: number,
): number {
  return (
    startingNetWorth +
    transactions.reduce(
      (sum, transaction) =>
        transaction.type === 'transfer' ? sum : sum + transaction.amount,
      0,
    )
  );
}

export function computeNetWorthChangePercent(
  transactions: Transaction[],
  startingNetWorth: number,
  referenceDate = new Date(),
): number {
  const startOfMonth = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    1,
  );

  const netWorthAtMonthStart =
    startingNetWorth +
    transactions
      .filter((transaction) => new Date(transaction.createdAt) < startOfMonth)
      .reduce(
        (sum, transaction) =>
          transaction.type === 'transfer' ? sum : sum + transaction.amount,
        0,
      );

  const currentNetWorth = computeTotalNetWorth(transactions, startingNetWorth);

  if (netWorthAtMonthStart === 0) {
    return currentNetWorth === 0 ? 0 : 100;
  }

  return (
    ((currentNetWorth - netWorthAtMonthStart) / Math.abs(netWorthAtMonthStart)) *
    100
  );
}

export function computePreviousMonthSpent(
  transactions: Transaction[],
  referenceDate = new Date(),
): number {
  const refunded = getRefundedByExpense(transactions);
  return transactions
    .filter(
      (transaction) =>
        transaction.type === 'expense' &&
        isPreviousMonth(transaction.createdAt, referenceDate),
    )
    .reduce((sum, transaction) => sum + getNetExpense(transaction, refunded), 0);
}

export function syncCategorySpent(
  categories: Category[],
  transactions: Transaction[],
  referenceDate = new Date(),
): Category[] {
  const spentByCategory = new Map<string, number>();
  const refunded = getRefundedByExpense(transactions);

  for (const transaction of transactions) {
    if (transaction.type !== 'expense') continue;
    if (!transaction.categoryId || transaction.amount >= 0) continue;
    if (!isCurrentMonth(transaction.createdAt, referenceDate)) continue;

    spentByCategory.set(
      transaction.categoryId,
      (spentByCategory.get(transaction.categoryId) ?? 0) +
        getNetExpense(transaction, refunded),
    );
  }

  return categories.map((category) => ({
    ...category,
    spent: spentByCategory.get(category.id) ?? 0,
  }));
}

export function getTopCategory(categories: Category[]): Category | undefined {
  return [...categories].sort((a, b) => b.spent - a.spent)[0];
}

export function getCategoryMap(categories: Category[]) {
  return new Map(categories.map((category) => [category.id, category]));
}

export function syncAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
): Account[] {
  const balanceByAccount = new Map<string, number>();

  for (const account of accounts) {
    balanceByAccount.set(account.id, account.startingBalance);
  }

  for (const transaction of transactions) {
    if (transaction.type === 'transfer') {
      const fromId = transaction.fromAccountId;
      const toId = transaction.toAccountId;
      const amt = Math.abs(transaction.amount);
      if (fromId) {
        balanceByAccount.set(fromId, (balanceByAccount.get(fromId) ?? 0) - amt);
      }
      if (toId) {
        balanceByAccount.set(toId, (balanceByAccount.get(toId) ?? 0) + amt);
      }
      continue;
    }

    if (!transaction.accountId) continue;
    balanceByAccount.set(
      transaction.accountId,
      (balanceByAccount.get(transaction.accountId) ?? 0) + transaction.amount,
    );
  }

  return accounts.map((account) => ({
    ...account,
    balance: balanceByAccount.get(account.id) ?? account.startingBalance,
  }));
}

export function computeTotalNetWorthFromAccounts(accounts: Account[]): number {
  return accounts.reduce((sum, account) => sum + account.balance, 0);
}

export function getAccountMap(accounts: Account[]) {
  return new Map(accounts.map((account) => [account.id, account]));
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addLocalDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return startOfLocalDay(next);
}

function parseAnchorDate(ymd: string, fallback: Date): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return startOfLocalDay(fallback);
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(dt.getTime()) ? startOfLocalDay(fallback) : startOfLocalDay(dt);
}

/** Inclusive start, exclusive end for the budget period containing `now`. */
export function getBudgetWindow(
  budget: Budget,
  now = new Date(),
): { start: Date; end: Date } {
  const ref = startOfLocalDay(now);
  const anchor = parseAnchorDate(budget.anchorDate, ref);

  switch (budget.period) {
    case 'weekly': {
      const offset = (ref.getDay() - anchor.getDay() + 7) % 7;
      const start = addLocalDays(ref, -offset);
      return { start, end: addLocalDays(start, 7) };
    }
    case 'biweekly': {
      const msPerDay = 24 * 60 * 60 * 1000;
      const daysSince = Math.floor((ref.getTime() - anchor.getTime()) / msPerDay);
      const periodIndex = Math.floor(daysSince / 14);
      const start = addLocalDays(anchor, periodIndex * 14);
      return { start, end: addLocalDays(start, 14) };
    }
    case 'monthly': {
      const start = new Date(ref.getFullYear(), ref.getMonth(), 1);
      const end = new Date(ref.getFullYear(), ref.getMonth() + 1, 1);
      return { start, end };
    }
    case 'quarterly': {
      const quarter = Math.floor(ref.getMonth() / 3);
      const start = new Date(ref.getFullYear(), quarter * 3, 1);
      const end = new Date(ref.getFullYear(), quarter * 3 + 3, 1);
      return { start, end };
    }
    case 'yearly': {
      const start = new Date(ref.getFullYear(), 0, 1);
      const end = new Date(ref.getFullYear() + 1, 0, 1);
      return { start, end };
    }
    case 'custom': {
      const days = Math.max(1, Math.floor(budget.customDays ?? 30));
      const msPerDay = 24 * 60 * 60 * 1000;
      const daysSince = Math.floor((ref.getTime() - anchor.getTime()) / msPerDay);
      const periodIndex = Math.floor(daysSince / days);
      const start = addLocalDays(anchor, periodIndex * days);
      return { start, end: addLocalDays(start, days) };
    }
    default:
      return {
        start: new Date(ref.getFullYear(), ref.getMonth(), 1),
        end: new Date(ref.getFullYear(), ref.getMonth() + 1, 1),
      };
  }
}

export function transactionMatchesBudget(transaction: Transaction, budget: Budget): boolean {
  const includeTypes: Array<'expense' | 'transfer'> = budget.includeTypes?.length
    ? budget.includeTypes
    : ['expense'];
  if (transaction.type !== 'expense' && transaction.type !== 'transfer') {
    return false;
  }
  if (!includeTypes.includes(transaction.type)) {
    return false;
  }

  if (budget.categoryIds?.length) {
    if (
      transaction.type !== 'expense' ||
      !transaction.categoryId ||
      !budget.categoryIds.includes(transaction.categoryId)
    ) {
      return false;
    }
  }

  if (budget.accountIds?.length) {
    const accountId =
      transaction.type === 'transfer' ? transaction.fromAccountId : transaction.accountId;
    if (!accountId || !budget.accountIds.includes(accountId)) {
      return false;
    }
  }

  return true;
}

export function computeBudgetSpent(
  budget: Budget,
  transactions: Transaction[],
  referenceDate = new Date(),
): number {
  const { start, end } = getBudgetWindow(budget, referenceDate);
  const refunded = getRefundedByExpense(transactions);
  const startMs = start.getTime();
  const endMs = end.getTime();

  return transactions
    .filter((transaction) => {
      if (!transactionMatchesBudget(transaction, budget)) return false;
      const t = new Date(transaction.createdAt).getTime();
      return t >= startMs && t < endMs;
    })
    .reduce((sum, transaction) => sum + getNetExpense(transaction, refunded), 0);
}

/** Unfiltered monthly budget used for legacy dashboard / settings sync. */
export function findOverallMonthlyBudget(budgets: Budget[]): Budget | undefined {
  return budgets.find(
    (budget) =>
      budget.active &&
      budget.period === 'monthly' &&
      (!budget.categoryIds || budget.categoryIds.length === 0) &&
      (!budget.accountIds || budget.accountIds.length === 0),
  );
}

export function resolveMonthlyBudgetAmount(budgets: Budget[], settingsMonthly: number): number {
  return findOverallMonthlyBudget(budgets)?.amount ?? settingsMonthly;
}

export function budgetPeriodLabel(budget: Budget): string {
  switch (budget.period) {
    case 'weekly':
      return 'Weekly';
    case 'biweekly':
      return 'Every 2 weeks';
    case 'monthly':
      return 'Monthly';
    case 'quarterly':
      return 'Quarterly';
    case 'yearly':
      return 'Yearly';
    case 'custom':
      return `${Math.max(1, budget.customDays ?? 30)} days`;
    default:
      return 'Period';
  }
}

export function daysInMonth(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

/** Spending per day of the month (index 0 = the 1st), after refunds. */
export function getDailySpend(
  transactions: Transaction[],
  month: Date,
  budget?: Budget,
): number[] {
  const refunded = getRefundedByExpense(transactions);
  const days = new Array<number>(daysInMonth(month)).fill(0);
  for (const tx of transactions) {
    if (budget ? !transactionMatchesBudget(tx, budget) : tx.type !== 'expense') continue;
    if (!isCurrentMonth(tx.createdAt, month)) continue;
    days[new Date(tx.createdAt).getDate() - 1]! += getNetExpense(tx, refunded);
  }
  return days;
}

export function sumDays(days: number[], through = days.length): number {
  return days.slice(0, through).reduce((sum, value) => sum + value, 0);
}

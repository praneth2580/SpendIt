import type { Account, Budget, Category, Transaction } from '../store/types';
import { dayOfMonth, daysInMonth, getMonthEnd, getMonthStart, isSameMonth } from './month';
import { getLinkedRefundTotal, getNetExpense, getRefundedByExpense, roundMoney } from './refunds';
import { getCategoryParts, hasCategory } from './splits';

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
        isSameMonth(transaction.createdAt, referenceDate),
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
        isSameMonth(transaction.createdAt, referenceDate),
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
  const startOfMonth = getMonthStart(referenceDate);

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
        isSameMonth(transaction.createdAt, getMonthStart(referenceDate, -1)),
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
    if (!isSameMonth(transaction.createdAt, referenceDate)) continue;

    for (const part of getCategoryParts(transaction, getNetExpense(transaction, refunded))) {
      spentByCategory.set(
        part.categoryId,
        (spentByCategory.get(part.categoryId) ?? 0) + part.amount,
      );
    }
  }

  return categories.map((category) => ({
    ...category,
    spent: roundMoney(spentByCategory.get(category.id) ?? 0),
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
      return { start: getMonthStart(ref), end: getMonthEnd(ref) };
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
        start: getMonthStart(ref),
        end: getMonthEnd(ref),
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
      !budget.categoryIds.some((id) => hasCategory(transaction, id))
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

/** What an expense or transfer takes from a budget, after refunds. */
function getBudgetedAmount(
  transaction: Transaction,
  budget: Budget,
  refunded: Map<string, number>,
): number {
  if (!transactionMatchesBudget(transaction, budget)) return 0;
  const net = getNetExpense(transaction, refunded);
  const ids = budget.categoryIds;
  if (!ids?.length) return net;
  return getCategoryParts(transaction, net)
    .filter((part) => ids.includes(part.categoryId))
    .reduce((sum, part) => sum + part.amount, 0);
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

  const spent = transactions
    .filter((transaction) => {
      const t = new Date(transaction.createdAt).getTime();
      return t >= startMs && t < endMs;
    })
    .reduce((sum, transaction) => sum + getBudgetedAmount(transaction, budget, refunded), 0);
  return roundMoney(spent);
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

/** Spending per day of the month (index 0 = its first day), after refunds. */
export function getDailySpend(
  transactions: Transaction[],
  month: Date,
  budget?: Budget,
): number[] {
  const refunded = getRefundedByExpense(transactions);
  const days = new Array<number>(daysInMonth(month)).fill(0);
  for (const tx of transactions) {
    if (!budget && tx.type !== 'expense') continue;
    if (!isSameMonth(tx.createdAt, month)) continue;
    days[dayOfMonth(new Date(tx.createdAt)) - 1]! += budget
      ? getBudgetedAmount(tx, budget, refunded)
      : getNetExpense(tx, refunded);
  }
  return days;
}

export function sumDays(days: number[], through = days.length): number {
  return days.slice(0, through).reduce((sum, value) => sum + value, 0);
}

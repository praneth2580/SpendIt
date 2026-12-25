import type { Account, Category, PaymentMethod, Transaction } from '../store/types';
import { getMonthEnd, getMonthStart } from './month';
import { getNetExpense, getRefundedByExpense, roundMoney } from './refunds';
import { merchantKey } from './reports';
import { getCategoryParts } from './splits';

const MONTHS = 12;
const RECENT = 10;

export type Breakdown = {
  /** Spending per month, oldest first, this month last */
  months: { start: Date; spent: number }[];
  thisMonth: number;
  /** Average of the months before this one that had any */
  usual: number;
  /** Over the 12 months */
  total: number;
  count: number;
  averagePayment: number;
  last?: Transaction;
  recent: { tx: Transaction; amount: number }[];
  /** Merchants of a category, or categories of a merchant, biggest first */
  related: { key: string; name: string; amount: number }[];
};

type Input = { transactions: Transaction[]; categories: Category[] };

/** Twelve months of one slice of spending; `amountOf` says how much of an expense belongs to it. */
function build(
  transactions: Transaction[],
  amountOf: (tx: Transaction, net: number) => number,
  relatedOf: (tx: Transaction) => { key: string; name: string } | undefined,
  now: Date,
): Breakdown {
  const refunded = getRefundedByExpense(transactions);
  const starts = Array.from({ length: MONTHS }, (_, i) => getMonthStart(now, i - MONTHS + 1));
  const from = starts[0]!;
  const to = getMonthEnd(now);
  const months = starts.map((start) => ({ start, spent: 0 }));
  const related = new Map<string, { key: string; name: string; amount: number; at: string }>();
  const hits: { tx: Transaction; amount: number }[] = [];

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const at = new Date(tx.createdAt);
    if (at < from || at >= to) continue;
    const amount = amountOf(tx, getNetExpense(tx, refunded));
    if (amount <= 0) continue;
    let index = MONTHS - 1;
    while (index > 0 && at < starts[index]!) index--;
    months[index]!.spent += amount;
    hits.push({ tx, amount });
    const other = relatedOf(tx);
    if (other) {
      const entry = related.get(other.key) ?? { ...other, amount: 0, at: tx.createdAt };
      entry.amount += amount;
      // The latest spelling wins, like everywhere else.
      if (tx.createdAt >= entry.at) {
        entry.name = other.name;
        entry.at = tx.createdAt;
      }
      related.set(other.key, entry);
    }
  }

  const earlier = months.slice(0, -1).filter((m) => m.spent > 0);
  const total = months.reduce((sum, m) => sum + m.spent, 0);
  hits.sort((a, b) => b.tx.createdAt.localeCompare(a.tx.createdAt));
  return {
    months: months.map((m) => ({ ...m, spent: roundMoney(m.spent) })),
    thisMonth: roundMoney(months.at(-1)!.spent),
    usual: earlier.length ? roundMoney(earlier.reduce((sum, m) => sum + m.spent, 0) / earlier.length) : 0,
    total: roundMoney(total),
    count: hits.length,
    averagePayment: hits.length ? roundMoney(total / hits.length) : 0,
    last: hits[0]?.tx,
    recent: hits.slice(0, RECENT),
    related: [...related.values()]
      .map(({ key, name, amount }) => ({ key, name, amount: roundMoney(amount) }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5),
  };
}

/** One category, splits included, with the merchants it went to. */
export function categoryBreakdown({ transactions }: Input, categoryId: string, now = new Date()): Breakdown {
  return build(
    transactions,
    (tx, net) =>
      getCategoryParts(tx, net)
        .filter((part) => part.categoryId === categoryId)
        .reduce((sum, part) => sum + part.amount, 0),
    (tx) => {
      const key = merchantKey(tx.merchant);
      return key ? { key, name: tx.merchant.trim() } : undefined;
    },
    now,
  );
}

/** One merchant name, however it was spelled, with the categories it was put in. */
export function merchantBreakdown({ transactions, categories }: Input, key: string, now = new Date()): Breakdown {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  return build(
    transactions,
    (tx, net) => (merchantKey(tx.merchant) === key ? net : 0),
    (tx) => (tx.categoryId ? { key: tx.categoryId, name: names.get(tx.categoryId) ?? 'Other' } : undefined),
    now,
  );
}

export type PaymentSplit = {
  byMethod: { method: PaymentMethod | 'unknown'; amount: number; count: number }[];
  byAccount: { id: string; name: string; amount: number }[];
  total: number;
};

/** How a range's spending was paid: by method, and from which account. */
export function getPaymentSplit(
  transactions: Transaction[],
  accounts: Account[],
  start: Date,
  end: Date,
): PaymentSplit {
  const refunded = getRefundedByExpense(transactions);
  const methods = new Map<PaymentSplit['byMethod'][number]['method'], { amount: number; count: number }>();
  const byAccount = new Map<string, number>();
  let total = 0;
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const at = new Date(tx.createdAt);
    if (at < start || at >= end) continue;
    const amount = getNetExpense(tx, refunded);
    if (amount <= 0) continue;
    total += amount;
    const method = tx.paymentMethod ?? 'unknown';
    const entry = methods.get(method) ?? { amount: 0, count: 0 };
    entry.amount += amount;
    entry.count += 1;
    methods.set(method, entry);
    if (tx.accountId) byAccount.set(tx.accountId, (byAccount.get(tx.accountId) ?? 0) + amount);
  }
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  return {
    byMethod: [...methods.entries()]
      .map(([method, v]) => ({ method, amount: roundMoney(v.amount), count: v.count }))
      .sort((a, b) => b.amount - a.amount),
    byAccount: [...byAccount.entries()]
      .filter(([id]) => names.has(id))
      .map(([id, amount]) => ({ id, name: names.get(id)!, amount: roundMoney(amount) }))
      .sort((a, b) => b.amount - a.amount),
    total: roundMoney(total),
  };
}

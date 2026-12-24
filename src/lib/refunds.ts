import type { RefundLink, Transaction } from '../store/types';

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Total refunded per original expense id. Pass `excludeRefundId` to ignore one refund. */
export function getRefundedByExpense(
  transactions: Transaction[],
  excludeRefundId?: string,
): Map<string, number> {
  const refunded = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type !== 'income' || tx.id === excludeRefundId) continue;
    for (const link of tx.refundLinks ?? []) {
      refunded.set(
        link.transactionId,
        roundMoney((refunded.get(link.transactionId) ?? 0) + link.amount),
      );
    }
  }
  return refunded;
}

/** The part of an income transaction that pays back earlier expenses. */
export function getLinkedRefundTotal(tx: Transaction): number {
  if (tx.type !== 'income') return 0;
  return roundMoney((tx.refundLinks ?? []).reduce((sum, link) => sum + link.amount, 0));
}

/** Expense amount left after refunds. */
export function getNetExpense(tx: Transaction, refundedByExpense: Map<string, number>): number {
  return Math.max(0, roundMoney(Math.abs(tx.amount) - (refundedByExpense.get(tx.id) ?? 0)));
}

/**
 * Keep refund links consistent after any change: originals must be existing expenses,
 * and links can exceed neither the refund nor the original. Older refunds win.
 * Expects transactions sorted newest first.
 */
export function reconcileRefundLinks(transactions: Transaction[]): {
  transactions: Transaction[];
  changedIds: string[];
} {
  const expenseLeft = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type === 'expense') expenseLeft.set(tx.id, Math.abs(tx.amount));
  }

  const next = [...transactions];
  const changedIds: string[] = [];

  for (let i = next.length - 1; i >= 0; i -= 1) {
    const tx = next[i]!;
    if (!tx.refundLinks) continue;

    let refundLeft = tx.type === 'income' ? Math.abs(tx.amount) : 0;
    const links: RefundLink[] = [];
    for (const link of tx.refundLinks) {
      const available = expenseLeft.get(link.transactionId) ?? 0;
      const amount = roundMoney(Math.min(link.amount, available, refundLeft));
      if (!(amount > 0)) continue;
      links.push({ transactionId: link.transactionId, amount });
      expenseLeft.set(link.transactionId, roundMoney(available - amount));
      refundLeft = roundMoney(refundLeft - amount);
    }

    const unchanged =
      links.length > 0 &&
      links.length === tx.refundLinks.length &&
      links.every((link, index) => link.amount === tx.refundLinks![index]!.amount);
    if (unchanged) continue;

    next[i] = {
      ...tx,
      refundLinks: links.length > 0 ? links : undefined,
      refundKind: links.length > 0 ? tx.refundKind : undefined,
    };
    changedIds.push(tx.id);
  }

  return { transactions: next, changedIds };
}

/** Form state for one link. `amount: null` fills in as much as fits. */
export type RefundLinkDraft = { transactionId: string; amount: string | null };

export type ResolvedRefundRow = {
  transactionId: string;
  amount: number;
  /** Most this refund can put on the original */
  available: number;
  error?: string;
};

export type ResolvedRefund = {
  rows: ResolvedRefundRow[];
  linked: number;
  /** Part of the refund that stays ordinary income */
  unlinked: number;
  overLinked: boolean;
  valid: boolean;
};

export function toRefundDrafts(links?: RefundLink[]): RefundLinkDraft[] {
  return (links ?? []).map((link) => ({
    transactionId: link.transactionId,
    amount: String(link.amount),
  }));
}

export function resolveRefundDrafts(args: {
  drafts: RefundLinkDraft[];
  refundAmount: number;
  transactions: Transaction[];
  refundId?: string;
}): ResolvedRefund {
  const total = Number.isFinite(args.refundAmount) ? Math.max(0, args.refundAmount) : 0;
  const refunded = getRefundedByExpense(args.transactions, args.refundId);
  const typed = args.drafts.map((d) => (d.amount === null ? null : Number.parseFloat(d.amount)));
  let left = roundMoney(
    total - typed.reduce<number>((sum, n) => sum + (n != null && n > 0 ? n : 0), 0),
  );

  const rows = args.drafts.map((draft, index): ResolvedRefundRow => {
    const original = args.transactions.find(
      (tx) => tx.id === draft.transactionId && tx.type === 'expense',
    );
    const available = original ? getNetExpense(original, refunded) : 0;
    const typedAmount = typed[index];

    if (typedAmount == null) {
      const amount = roundMoney(Math.max(0, Math.min(left, available)));
      left = roundMoney(left - amount);
      return {
        transactionId: draft.transactionId,
        amount,
        available,
        error: amount > 0 ? undefined : 'Nothing left to link. Lower another amount or remove this.',
      };
    }

    const amount = Number.isFinite(typedAmount) ? roundMoney(typedAmount) : 0;
    let error: string | undefined;
    if (!(amount > 0)) error = 'Enter an amount above 0.';
    else if (amount > available) error = 'More than what is left on this expense.';
    return { transactionId: draft.transactionId, amount, available, error };
  });

  const linked = roundMoney(rows.reduce((sum, row) => sum + row.amount, 0));
  const overLinked = linked > roundMoney(total);
  return {
    rows,
    linked,
    unlinked: Math.max(0, roundMoney(total - linked)),
    overLinked,
    valid: !overLinked && rows.every((row) => !row.error),
  };
}

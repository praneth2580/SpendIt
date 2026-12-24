import type { CategorySplit, Transaction } from '../store/types';
import { roundMoney } from './refunds';

/**
 * What an expense puts on each category. `net` is what is left of it after refunds, which
 * lower every part equally.
 */
export function getCategoryParts(
  tx: Transaction,
  net = Math.abs(tx.amount),
): { categoryId: string; amount: number }[] {
  if (tx.type !== 'expense' || !tx.categoryId) return [];
  const total = Math.abs(tx.amount);
  if (!tx.splits?.length || total <= 0) return [{ categoryId: tx.categoryId, amount: net }];

  let rest = total;
  const parts = tx.splits.map((split) => {
    const amount = Math.min(split.amount, rest);
    rest -= amount;
    return { categoryId: split.categoryId, amount: (amount / total) * net };
  });
  return [{ categoryId: tx.categoryId, amount: (rest / total) * net }, ...parts].filter(
    (part) => part.amount > 0,
  );
}

export function hasCategory(tx: Transaction, categoryId: string): boolean {
  return (
    tx.categoryId === categoryId ||
    Boolean(tx.splits?.some((split) => split.categoryId === categoryId))
  );
}

/** Form state for one extra category. */
export type SplitDraft = { categoryId: string; amount: string };

export function toSplitDrafts(splits?: CategorySplit[]): SplitDraft[] {
  return (splits ?? []).map((s) => ({ categoryId: s.categoryId, amount: String(s.amount) }));
}

export function resolveSplits(drafts: SplitDraft[], total: number, mainCategoryId: string) {
  const splits = drafts.map((draft) => ({
    categoryId: draft.categoryId,
    amount: roundMoney(Number.parseFloat(draft.amount) || 0),
  }));
  const rest = roundMoney(
    (Number.isFinite(total) ? total : 0) - splits.reduce((sum, s) => sum + s.amount, 0),
  );
  const ids = [mainCategoryId, ...splits.map((s) => s.categoryId)];
  let error: string | undefined;
  if (splits.some((s) => !s.categoryId)) error = 'Choose a category for each part.';
  else if (new Set(ids).size < ids.length) error = 'Use each category once.';
  else if (splits.some((s) => !(s.amount > 0))) error = 'Enter an amount for each part.';
  else if (splits.length > 0 && rest <= 0) error = 'The parts add up to the whole amount or more.';
  return { splits, rest, error };
}

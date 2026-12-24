import type { Transaction } from '../store/types';

const RECENT = 200;

/** Most used first, based on recent transactions. Unused items keep their order. */
export function sortByUse<T extends { id: string }>(
  items: T[],
  transactions: Transaction[],
  pick: (tx: Transaction) => string | undefined,
): T[] {
  const counts = new Map<string, number>();
  for (const tx of transactions.slice(0, RECENT)) {
    const id = pick(tx);
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...items].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
}

/** Category last used for the same description. */
export function findCategoryForNote(note: string, transactions: Transaction[]): string | undefined {
  const target = note.trim().toLowerCase();
  if (!target) return undefined;
  return transactions.find(
    (tx) => tx.type === 'expense' && tx.categoryId && tx.merchant.trim().toLowerCase() === target,
  )?.categoryId;
}

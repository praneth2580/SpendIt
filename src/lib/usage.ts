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

export type Repeat = Pick<
  Transaction,
  'merchant' | 'categoryId' | 'accountId' | 'personId' | 'paymentMethod'
> & { amount: number };

const NEARBY_HOURS = 2;

/**
 * Things entered before, most likely first: often used, and used around this time of day.
 * With `typed`, only names that contain it.
 */
export function getRepeats(
  transactions: Transaction[],
  type: 'expense' | 'income',
  options: { typed?: string; ignoreNames?: string[]; now?: Date; limit?: number } = {},
): Repeat[] {
  const { typed = '', ignoreNames = [], now = new Date(), limit = 6 } = options;
  const search = typed.trim().toLowerCase();
  const ignored = new Set(ignoreNames.map((name) => name.toLowerCase()));
  const found = new Map<string, { repeat: Repeat; score: number }>();

  for (const tx of transactions.filter((t) => t.type === type).slice(0, RECENT)) {
    const key = tx.merchant.trim().toLowerCase();
    // Refunds belong to one purchase, so repeating them makes no sense.
    if (!key || ignored.has(key) || tx.refundLinks?.length) continue;
    if (search && (!key.includes(search) || key === search)) continue;
    const hours = Math.abs(new Date(tx.createdAt).getHours() - now.getHours());
    const score = Math.min(hours, 24 - hours) <= NEARBY_HOURS ? 2 : 1;
    const known = found.get(key);
    if (known) known.score += score;
    else {
      const { merchant, categoryId, accountId, personId, paymentMethod } = tx;
      found.set(key, {
        repeat: { merchant, categoryId, accountId, personId, paymentMethod, amount: Math.abs(tx.amount) },
        score,
      });
    }
  }

  return [...found.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.repeat);
}

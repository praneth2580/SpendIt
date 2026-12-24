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

export type RepeatContext = {
  /** Only names that contain this */
  typed?: string;
  /** What has been filled in so far. Entries that agree with it come first. */
  amount?: number;
  categoryId?: string;
  personId?: string;
  paymentMethod?: string;
  ignoreNames?: string[];
  now?: Date;
  limit?: number;
};

const NEARBY_HOURS = 2;
/** After this many days an entry counts half as much. */
const HALF_LIFE_DAYS = 60;

function amountFit(entered: number | undefined, past: number): number {
  if (!entered) return 1;
  const difference = Math.abs(past - entered) / Math.max(past, entered);
  if (difference < 0.001) return 20;
  if (difference <= 0.1) return 5;
  if (difference <= 0.25) return 1.5;
  return 0.3;
}

/** How well a past entry fits what is being entered now. */
function fit(tx: Transaction, context: RepeatContext, now: Date): number {
  const created = new Date(tx.createdAt);
  const days = Math.max(0, (now.getTime() - created.getTime()) / 86_400_000);
  const hours = Math.abs(created.getHours() - now.getHours());
  let score = 0.5 ** (days / HALF_LIFE_DAYS);
  if (Math.min(hours, 24 - hours) <= NEARBY_HOURS) score *= 2;
  score *= amountFit(context.amount, Math.abs(tx.amount));
  if (context.categoryId) score *= tx.categoryId === context.categoryId ? 8 : 0.1;
  if (context.personId) score *= tx.personId === context.personId ? 3 : 0.5;
  if (context.paymentMethod) score *= tx.paymentMethod === context.paymentMethod ? 1.5 : 0.8;
  return score;
}

/**
 * Names entered before, best fit first: same amount, category and person, used often, recently
 * and around this time of day. Each comes with the details of its best fitting entry.
 */
export function getRepeats(
  transactions: Transaction[],
  type: 'expense' | 'income',
  context: RepeatContext = {},
): Repeat[] {
  const { typed = '', ignoreNames = [], now = new Date(), limit = 6 } = context;
  const search = typed.trim().toLowerCase();
  const ignored = new Set(ignoreNames.map((name) => name.toLowerCase()));
  const found = new Map<string, { best: Transaction; bestScore: number; score: number }>();

  for (const tx of transactions) {
    if (tx.type !== type) continue;
    const key = tx.merchant.trim().toLowerCase();
    // Refunds belong to one purchase, so repeating them makes no sense.
    if (!key || ignored.has(key) || tx.refundLinks?.length) continue;
    if (search && (!key.includes(search) || key === search)) continue;
    const score = fit(tx, context, now) * (search && key.startsWith(search) ? 3 : 1);
    const known = found.get(key);
    if (!known) found.set(key, { best: tx, bestScore: score, score });
    else {
      known.score += score;
      if (score > known.bestScore) {
        known.best = tx;
        known.bestScore = score;
      }
    }
  }

  return [...found.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ best }) => ({
      merchant: best.merchant,
      categoryId: best.categoryId,
      accountId: best.accountId,
      personId: best.personId,
      paymentMethod: best.paymentMethod,
      amount: Math.abs(best.amount),
    }));
}

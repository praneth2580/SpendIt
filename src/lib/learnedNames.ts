import type { Category, Transaction, TransactionType } from '../store/types';

const clean = (name: string) => name.trim().toLowerCase();

/** The last correction made to a payment to or from this name, as the bank writes it. */
export function findCorrection(
  smsName: string,
  type: TransactionType,
  transactions: Transaction[],
): Transaction | undefined {
  const name = clean(smsName);
  if (!name) return undefined;
  let latest: Transaction | undefined;
  for (const tx of transactions) {
    if (!tx.correctedAt || tx.type !== type || clean(tx.smsName ?? '') !== name) continue;
    if (!latest || tx.correctedAt > latest.correctedAt!) latest = tx;
  }
  return latest;
}

/** Bank name to your name, for the notifications Android shows while the app is closed. */
export function getLearnedNames(transactions: Transaction[]): Record<string, string> {
  const names: Record<string, string> = {};
  const seen: Record<string, string> = {};
  for (const tx of transactions) {
    if (!tx.correctedAt || !tx.smsName || tx.type === 'transfer') continue;
    const key = clean(tx.smsName);
    if (seen[key] && seen[key] >= tx.correctedAt) continue;
    seen[key] = tx.correctedAt;
    names[key] = tx.merchant;
  }
  return names;
}

export type CategoryChoice = { id: string; name: string };

/** Bank name to the category you gave it, for the buttons on payment notifications. */
export function getLearnedCategories(
  transactions: Transaction[],
  categories: Category[],
): Record<string, CategoryChoice> {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const learned: Record<string, CategoryChoice> = {};
  const seen: Record<string, string> = {};
  for (const tx of transactions) {
    if (!tx.correctedAt || !tx.smsName || tx.type !== 'expense') continue;
    const key = clean(tx.smsName);
    if (seen[key] && seen[key] >= tx.correctedAt) continue;
    seen[key] = tx.correctedAt;
    const category = byId.get(tx.categoryId ?? '');
    if (category) learned[key] = { id: category.id, name: category.name };
    else delete learned[key];
  }
  return learned;
}

const TOP_DAYS = 90;

/** The categories used most lately, or the first ones when there's nothing to go by. */
export function getTopCategories(
  transactions: Transaction[],
  categories: Category[],
  count = 3,
  now = new Date(),
): CategoryChoice[] {
  const since = now.getTime() - TOP_DAYS * 86_400_000;
  const uses = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type !== 'expense' || !tx.categoryId) continue;
    if (new Date(tx.createdAt).getTime() < since) continue;
    uses.set(tx.categoryId, (uses.get(tx.categoryId) ?? 0) + 1);
  }
  return categories
    .map((category, index) => ({ category, index, uses: uses.get(category.id) ?? 0 }))
    .sort((a, b) => b.uses - a.uses || a.index - b.index)
    .slice(0, count)
    .map(({ category }) => ({ id: category.id, name: category.name }));
}

import type { Transaction, TransactionType } from '../store/types';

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

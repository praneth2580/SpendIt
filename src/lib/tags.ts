import type { Transaction } from '../store/types';
import { getNetExpense, getRefundedByExpense } from './refunds';

/** "#Goa Trip" → "goa-trip". Empty when nothing is left. */
export function normalizeTag(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}_-]/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function addTags(tags: string[] | undefined, ...added: string[]): string[] {
  const next = [...(tags ?? [])];
  for (const raw of added) {
    const tag = normalizeTag(raw);
    if (tag && !next.includes(tag)) next.push(tag);
  }
  return next;
}

/** "Dinner #goa #friends" → "Dinner" and ["goa", "friends"]. */
export function takeTags(text: string): { text: string; tags: string[] } {
  const tags = addTags([], ...(text.match(/#[\p{L}\p{N}_-]+/gu) ?? []));
  return {
    text: text.replace(/(^|\s)#[\p{L}\p{N}_-]+/gu, '').replace(/\s+/g, ' ').trim(),
    tags,
  };
}

export type TagSummary = {
  tag: string;
  count: number;
  /** Spent, less what was paid back */
  spent: number;
  lastUsed: string;
};

/** Every tag in use, the most recently used first. */
export function summarizeTags(transactions: Transaction[]): TagSummary[] {
  const byTag = new Map<string, TagSummary>();
  const refunded = getRefundedByExpense(transactions);
  for (const tx of transactions) {
    for (const tag of tx.tags ?? []) {
      const summary = byTag.get(tag) ?? { tag, count: 0, spent: 0, lastUsed: tx.createdAt };
      summary.count += 1;
      if (tx.type === 'expense') summary.spent += getNetExpense(tx, refunded);
      if (tx.createdAt > summary.lastUsed) summary.lastUsed = tx.createdAt;
      byTag.set(tag, summary);
    }
  }
  return [...byTag.values()].sort((a, b) => b.lastUsed.localeCompare(a.lastUsed));
}

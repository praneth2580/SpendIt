import type { AppDataState, PendingUpiImport, Transaction } from '../store/types';
import { daysBetween, matchWindowDays } from './recurring';

const TYPED_WITHIN_MS = 30 * 60 * 1000;

export function isFromSms(tx: Transaction): boolean {
  return tx.id.startsWith('sms-');
}

const sameAmount = (tx: Transaction, amount: number) =>
  Math.abs(Math.abs(tx.amount) - Math.abs(amount)) < 0.005;

function sameName(a: string, b: string): boolean {
  const [x, y] = [a, b].map((name) => name.trim().toLowerCase());
  return Boolean(x && y) && (x!.includes(y!) || y!.includes(x!));
}

/**
 * Finds the entry a payment message is about, when it was typed by hand or made by a recurring
 * payment before the message was read. (Two messages about one payment: PaymentMatch.java.)
 */
export function findAlreadyAdded(
  payment: PendingUpiImport,
  app: Pick<AppDataState, 'transactions' | 'recurringRules' | 'settings'>,
): Transaction | undefined {
  const at = new Date(payment.timestamp);
  const apart = (tx: Transaction) => Math.abs(new Date(tx.createdAt).getTime() - payment.timestamp);
  return app.transactions
    .filter((tx) => {
      // An entry stands for one message, so a second equal payment is still added.
      if (isFromSms(tx) || tx.smsId) return false;
      if (tx.type !== payment.type || !sameAmount(tx, payment.amount)) return false;
      if (apart(tx) <= TYPED_WITHIN_MS) return true;
      const days = daysBetween(new Date(tx.createdAt), at);
      const rule = app.recurringRules.find((r) => r.id === tx.recurringRuleId);
      if (rule) return days <= matchWindowDays(rule, app.settings);
      return days === 0 && sameName(tx.merchant, payment.name);
    })
    .sort((a, b) => apart(a) - apart(b))[0];
}

/** A payment that a message already added on this day, to warn before it is typed again. */
export function findSmsTwin(
  transactions: Transaction[],
  entry: { type: Transaction['type']; amount: number; date: Date },
): Transaction | undefined {
  return transactions.find(
    (tx) =>
      isFromSms(tx) &&
      tx.type === entry.type &&
      sameAmount(tx, entry.amount) &&
      daysBetween(new Date(tx.createdAt), entry.date) === 0,
  );
}

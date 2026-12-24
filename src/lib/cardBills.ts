import type { CardBill } from '../store/types';

const DAY = 86_400_000;
/** A paid bill is remembered this long, so a late reminder doesn't bring it back. */
const KEEP_DAYS = 45;

const dueTime = (bill: CardBill) => new Date(`${bill.dueOn}T00:00:00`).getTime();

/** Adds a bill, or replaces the earlier one of the same card. */
export function putCardBill(bills: CardBill[], bill: CardBill, now = Date.now()): CardBill[] {
  const kept = bills.filter((b) => now - dueTime(b) < KEEP_DAYS * DAY);
  const same = kept.find((b) => b.id === bill.id);
  if (same?.paid && same.dueOn === bill.dueOn) return kept;
  return [...kept.filter((b) => b.id !== bill.id), bill];
}

/** Takes a payment off the bill it was for. Returns the same list when none fits. */
export function payCardBill(bills: CardBill[], amount: number, text: string): CardBill[] {
  const open = bills.filter((bill) => !bill.paid);
  const bill =
    open.find((b) => {
      const tail = /\d{4}$/.exec(b.name)?.[0];
      return tail !== undefined && new RegExp(`(?<!\\d)${tail}(?!\\d)`).test(text);
    }) ?? open.find((b) => Math.abs(b.amount - amount) < 1);
  if (!bill) return bills;
  const left = Math.round((bill.amount - amount) * 100) / 100;
  return bills.map((b) =>
    b !== bill ? b : left < 1 ? { ...b, paid: true } : { ...b, amount: left },
  );
}

export function getUnpaidCardBills(bills: CardBill[] = []): CardBill[] {
  return bills.filter((bill) => !bill.paid).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}

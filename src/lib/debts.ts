import { v4 as uuidv4 } from 'uuid';
import type { Person, PersonShare, RefundLink, Transaction } from '../store/types';
import { formatCurrency } from './format';
import { getNetExpense, getRefundedByExpense, roundMoney } from './refunds';

export type DebtItem = { tx: Transaction; amount: number };

export type PersonDebt = {
  /** Shared expenses they haven't paid back yet, oldest first */
  theyOwe: DebtItem[];
  owed: number;
  /** What they paid for you and you haven't paid back yet, oldest first */
  youOwe: DebtItem[];
  owing: number;
  /** Above 0 when they owe you */
  balance: number;
};

const NOTHING: PersonDebt = { theyOwe: [], owed: 0, youOwe: [], owing: 0, balance: 0 };

const sum = (items: DebtItem[]) => roundMoney(items.reduce((total, i) => total + i.amount, 0));

export function getDebts(transactions: Transaction[]): Map<string, PersonDebt> {
  // Repayments per expense and person. "" collects those without a name.
  const repaid = new Map<string, number>();
  const settled = new Map<string, number>();
  const people = new Set<string>();
  const add = (map: Map<string, number>, key: string, amount: number) =>
    map.set(key, roundMoney((map.get(key) ?? 0) + amount));

  for (const tx of transactions) {
    if (tx.type === 'income' && tx.refundKind === 'repayment') {
      for (const link of tx.refundLinks ?? []) {
        add(repaid, `${link.transactionId}|${tx.personId ?? ''}`, link.amount);
      }
    }
    if (tx.settlesDebt && tx.personId) add(settled, tx.personId, Math.abs(tx.amount));
    if (tx.paidById) people.add(tx.paidById);
    for (const share of tx.shares ?? []) people.add(share.personId);
  }

  const oldestFirst = [...transactions].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const debts = new Map<string, PersonDebt>();
  for (const personId of people) {
    const theyOwe: DebtItem[] = [];
    const youOwe: DebtItem[] = [];
    let paidBack = settled.get(personId) ?? 0;
    for (const tx of oldestFirst) {
      if (tx.type !== 'expense') continue;
      const share = tx.shares?.find((s) => s.personId === personId);
      if (share) {
        // With one person sharing, a repayment without a name can only be theirs.
        const unnamed = tx.shares!.length === 1 ? (repaid.get(`${tx.id}|`) ?? 0) : 0;
        const left = roundMoney(
          share.amount - (repaid.get(`${tx.id}|${personId}`) ?? 0) - unnamed,
        );
        if (left > 0) theyOwe.push({ tx, amount: left });
      }
      if (tx.paidById === personId) {
        const covered = Math.min(paidBack, Math.abs(tx.amount));
        paidBack = roundMoney(paidBack - covered);
        const left = roundMoney(Math.abs(tx.amount) - covered);
        if (left > 0) youOwe.push({ tx, amount: left });
      }
    }
    const owed = sum(theyOwe);
    const owing = sum(youOwe);
    debts.set(personId, { theyOwe, owed, youOwe, owing, balance: roundMoney(owed - owing) });
  }
  return debts;
}

export function getDebt(transactions: Transaction[], personId: string): PersonDebt {
  return getDebts(transactions).get(personId) ?? NOTHING;
}

/** Puts a repayment on the oldest shared expenses first. */
export function linkRepayment(
  items: DebtItem[],
  amount: number,
  transactions: Transaction[],
): RefundLink[] {
  const refunded = getRefundedByExpense(transactions);
  let left = amount;
  const links: RefundLink[] = [];
  for (const item of items) {
    const part = roundMoney(Math.min(left, item.amount, getNetExpense(item.tx, refunded)));
    if (part <= 0) continue;
    links.push({ transactionId: item.tx.id, amount: part });
    left = roundMoney(left - part);
  }
  return links;
}

export type Settlement = Omit<Transaction, 'createdAt'>;

/**
 * The entries that settle `amount` of the balance with a person. When you owe each other, the
 * smaller debt is first set off against the larger one, without money moving.
 */
export function buildSettlement(args: {
  person: Person;
  debt: PersonDebt;
  amount: number;
  accountId: string;
  transactions: Transaction[];
}): Settlement[] {
  const { person, debt, amount, accountId, transactions } = args;
  const entries: Settlement[] = [];
  const income = (value: number, links: RefundLink[]): Settlement => ({
    id: uuidv4(),
    merchant: `${person.name} paid you back`,
    amount: value,
    type: 'income',
    icon: 'arrow_downward',
    iconColor: 'secondary',
    personId: person.id,
    refundKind: 'repayment',
    refundLinks: links,
  });
  const payment = (value: number): Settlement => ({
    id: uuidv4(),
    merchant: `Paid ${person.name} back`,
    amount: value,
    type: 'transfer',
    icon: 'handshake',
    iconColor: 'primary',
    personId: person.id,
    settlesDebt: true,
  });

  const setOff = Math.min(debt.owed, debt.owing);
  let theyOwe = debt.theyOwe;
  if (setOff > 0) {
    const offsetId = uuidv4();
    const links = linkRepayment(theyOwe, setOff, transactions);
    entries.push({ ...income(setOff, links), offsetId }, { ...payment(setOff), offsetId });
    let used = setOff;
    theyOwe = theyOwe.flatMap((item) => {
      const part = Math.min(used, item.amount);
      used = roundMoney(used - part);
      const left = roundMoney(item.amount - part);
      return left > 0 ? [{ ...item, amount: left }] : [];
    });
  }
  if (amount > 0 && debt.balance > 0) {
    // The set-off above isn't in `transactions` yet, but `theyOwe` already leaves it out.
    entries.push({ ...income(amount, linkRepayment(theyOwe, amount, transactions)), accountId });
  } else if (amount > 0 && debt.balance < 0) {
    entries.push({ ...payment(amount), fromAccountId: accountId });
  }
  return entries;
}

const RECENT_MS = 30 * 24 * 60 * 60 * 1000;

/** Payments already in the app, such as from a message, that may be this settlement. */
export function findSettlementCandidates(
  transactions: Transaction[],
  person: Person,
  debt: PersonDebt,
  now = Date.now(),
): Transaction[] {
  const type = debt.balance > 0 ? 'income' : 'expense';
  const names = [person.name, ...(person.aliases ?? [])].map((n) => n.trim().toLowerCase());
  const amount = Math.abs(debt.balance);
  return transactions
    .filter((tx) => {
      if (tx.type !== type || tx.refundLinks?.length || tx.paidById || tx.shares?.length) return false;
      if (now - new Date(tx.createdAt).getTime() > RECENT_MS || Math.abs(tx.amount) > amount) return false;
      const text = `${tx.merchant} ${tx.smsName ?? ''}`.toLowerCase();
      return tx.personId === person.id || names.some((name) => name.length > 2 && text.includes(name));
    })
    .slice(0, 3);
}

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** A message to send by hand. */
export function buildReminder(person: Person, debt: PersonDebt, currency: string): string {
  const money = (value: number) => formatCurrency(value, currency);
  const items = debt.theyOwe.map(
    ({ tx, amount }) => `${tx.merchant} (${shortDate(tx.createdAt)}): ${money(amount)}`,
  );
  const lines = [`Hi ${person.name}, you owe me ${money(debt.balance)}.`, ...items];
  if (debt.owing > 0) lines.push(`Less what I owe you: ${money(debt.owing)}`);
  return `${lines.join('\n')}\nThanks!`;
}

/** Form state for sharing one expense. */
export type ShareDraft = {
  /** Someone else paid the whole bill */
  paidById?: string;
  people: string[];
  /** Amounts typed by hand, by person. "me" is your own part when someone else paid. */
  custom: Record<string, string>;
};

export const NO_SHARES: ShareDraft = { people: [], custom: {} };

export function toShareDraft(shares?: PersonShare[]): ShareDraft {
  return {
    people: (shares ?? []).map((s) => s.personId),
    custom: Object.fromEntries((shares ?? []).map((s) => [s.personId, String(s.amount)])),
  };
}

export type ResolvedShares = {
  shares: PersonShare[];
  /** Your own part */
  mine: number;
  error?: string;
};

/** Splits equally, except for amounts typed by hand. You take what rounding leaves over. */
export function resolveShares(draft: ShareDraft, total: number): ResolvedShares {
  const whole = Number.isFinite(total) ? Math.max(0, total) : 0;
  const typed = (id: string) =>
    draft.custom[id] === undefined ? undefined : roundMoney(Number.parseFloat(draft.custom[id]!) || 0);

  if (draft.paidById) {
    const equal = roundMoney(whole / (new Set([...draft.people, draft.paidById]).size + 1));
    const mine = typed('me') ?? equal;
    const error =
      whole > 0 && !(mine > 0)
        ? 'Enter your part.'
        : mine > whole
          ? 'Your part is more than the bill.'
          : undefined;
    return { shares: [], mine, error };
  }

  const fixed = draft.people.filter((id) => typed(id) !== undefined);
  const fixedTotal = fixed.reduce((total_, id) => total_ + typed(id)!, 0);
  const equal = roundMoney(
    Math.max(0, whole - fixedTotal) / (draft.people.length - fixed.length + 1),
  );
  const shares = draft.people.map((personId) => ({ personId, amount: typed(personId) ?? equal }));
  const mine = roundMoney(whole - shares.reduce((total_, s) => total_ + s.amount, 0));
  let error: string | undefined;
  if (whole > 0 && shares.some((s) => !(s.amount > 0))) error = 'Enter an amount for each person.';
  else if (mine < 0) error = 'The parts add up to more than the bill.';
  return { shares, mine, error };
}

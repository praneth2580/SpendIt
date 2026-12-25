import type { CardDueMessage, MoveKind, UpiSmsMessage } from '../plugins/upi-sms';
import { store } from '../store';
import {
  addAccount,
  addTransaction,
  clearPendingUpiImport,
  markSmsProcessed,
  setPendingUpiImport,
  settleRecurringWith,
  deleteTransaction,
  updateAccount,
  updateSettings,
  updateTransaction,
} from '../store/appSlice';
import type {
  Account,
  AppDataState,
  ExtractionRule,
  PendingUpiImport,
  Transaction,
} from '../store/types';
import { withBankBalance } from './bankBalance';
import { bankAccountName, findBankBySender, findBankOfAccount } from './banks';
import { payCardBill, putCardBill } from './cardBills';
import { findAlreadyAdded, isFromSms } from './duplicates';
import { applyNoteTemplate, findMatchingRule } from './extractionRules';
import { DEFAULT_EXTRACTION_RULES } from './extractionRuleTemplates';
import { formatCurrency } from './format';
import { findCorrection } from './learnedNames';
import { daysBetween, findRuleForPayment } from './recurring';
import { isSalaryRule, isSalaryText, SALARY_ICON } from './salary';
import { announceSaved } from './savedToast';
import {
  finishNotificationEdit,
  finishUpiSms,
  getNotificationEdits,
  getQueuedUpiSms,
} from './upiSms';
import { findCategoryForNote } from './usage';

type SmsText = { sender: string; body: string };

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** "SBI savings" for a message from "AD-SBIINB" or one that mentions SBI. */
function findByName({ sender, body }: SmsText, accounts: Account[]): Account | undefined {
  const fromBank = findBankBySender(sender);
  const ofBank = fromBank && accounts.find((a) => findBankOfAccount(a)?.id === fromBank.id);
  if (ofBank) return ofBank;

  const from = sender.toLowerCase();
  const text = body.toLowerCase();
  const names = accounts.map((account) => {
    const raw = account.name.trim().toLowerCase().split(/\s+/)[0] ?? '';
    const first = raw.length >= 3 ? raw : '';
    const bank = findBankOfAccount(account);
    const at = [
      first ? text.search(new RegExp(`(?<![a-z0-9])${escapeRegExp(first)}(?![a-z0-9])`)) : -1,
      bank ? text.search(bank.words) : -1,
    ].filter((i) => i >= 0);
    return { account, first, at: at.length > 0 ? Math.min(...at) : -1 };
  });
  // "debited from SBI to HDFC": your own bank is named first.
  const mentioned = names.filter(({ at }) => at >= 0).sort((a, b) => a.at - b.at);
  return (names.find(({ first }) => first && from.includes(first)) ?? mentioned[0])?.account;
}

/** Debit card payments come off the bank account, so only a credit card counts. */
function isCardMessage(message: SmsText): boolean {
  return /credit card/i.test(message.body) || Boolean(findBankBySender(message.sender)?.card);
}

/** A bank's card and its savings account often start with the same name. */
function findAccount(message: SmsText, accounts: Account[]): Account | undefined {
  const cards = accounts.filter((a) => a.type === 'credit');
  const others = accounts.filter((a) => a.type !== 'credit');
  const [first, second] = isCardMessage(message) ? [cards, others] : [others, cards];
  return findByName(message, first) ?? findByName(message, second);
}

/** The built-in rules start out with the Cash account, which no one chose for bank payments. */
function hasStartingAccount(rule: ExtractionRule): boolean {
  return DEFAULT_EXTRACTION_RULES.some(
    (preset) => preset.id === rule.id && preset.accountId === rule.accountId,
  );
}

/**
 * A payment from a bank the app has no account for gets one, so it isn't put on Cash.
 * A card payment gets the bank's card account. Skipped when a rule picks the account.
 */
async function addBankAccount(message: UpiSmsMessage) {
  const bank = findBankBySender(message.sender);
  if (!bank) return;
  const { accounts, extractionRules } = store.getState().app;
  const card = isCardMessage(message);
  const has = accounts.some(
    (a) => findBankOfAccount(a)?.id === bank.id && (a.type === 'credit') === card,
  );
  if (has) return;
  const rule = findMatchingRule(
    { sender: message.sender, body: message.body, merchant: message.name, type: message.type },
    extractionRules,
  );
  if (rule?.accountId && !hasStartingAccount(rule) && accounts.some((a) => a.id === rule.accountId)) {
    return;
  }
  await store
    .dispatch(
      addAccount({
        name: bankAccountName(bank, card),
        type: card ? 'credit' : 'savings',
        icon: card ? 'credit_card' : 'account_balance',
        color: 'primary',
        startingBalance: 0,
        bankId: bank.id,
        // The real starting balance comes from the first message that gives one.
        matchBankBalance: !card,
      }),
    )
    .unwrap();
}

/** Fills in what the message, the rules and earlier entries tell us. */
export function guessDetails(
  message: UpiSmsMessage,
  state: Pick<AppDataState, 'accounts' | 'categories' | 'transactions' | 'extractionRules'> &
    Partial<Pick<AppDataState, 'recurringRules' | 'settings'>>,
): PendingUpiImport {
  const { accounts, categories, transactions, extractionRules } = state;
  const rule = findMatchingRule(
    { sender: message.sender, body: message.body, merchant: message.name, type: message.type },
    extractionRules,
  );
  const type = rule && rule.transactionType !== 'any' ? rule.transactionType : message.type;
  // What was changed by hand last time beats the general rules.
  const learned = findCorrection(message.name, type, transactions);
  const name =
    learned?.merchant ??
    (rule ? applyNoteTemplate(rule.noteTemplate, message.name).trim() : message.name);
  const known = (id: string | undefined, list: { id: string }[]) =>
    list.some((item) => item.id === id) ? id : undefined;

  const accountId =
    known(rule && !hasStartingAccount(rule) ? rule.accountId : undefined, accounts) ??
    findAccount(message, accounts)?.id ??
    known(transactions.find((tx) => tx.paymentMethod === message.method)?.accountId, accounts) ??
    known(transactions.find((tx) => tx.accountId)?.accountId, accounts) ??
    accounts[0]?.id;
  const categoryId =
    type === 'expense'
      ? (known(learned?.categoryId, categories) ??
        known(rule?.categoryId, categories) ??
        known(findCategoryForNote(name, transactions), categories))
      : undefined;

  // Rent, a subscription or salary arriving as expected: it is that recurring payment.
  const recurring =
    state.recurringRules && state.settings
      ? findRuleForPayment(
          state.recurringRules,
          { type, amount: message.amount, at: new Date(message.timestamp) },
          transactions,
          state.settings,
        )
      : undefined;

  const salary =
    type === 'income' && (recurring ? isSalaryRule(recurring.rule) : isSalaryText(message.body));

  return {
    id: message.id,
    amount: message.amount,
    type,
    // A name the person gave this payer before wins over "Salary".
    name: recurring ? recurring.rule.name : salary && !learned ? 'Salary' : name,
    salary: salary || undefined,
    smsName: message.name || undefined,
    personId: learned?.personId,
    categoryId:
      recurring && type === 'expense' ? (known(recurring.rule.categoryId, categories) ?? categoryId) : categoryId,
    recurringRuleId: recurring?.rule.id,
    recurringDueAt: recurring?.dueAt.toISOString(),
    accountId,
    paymentMethod: message.method,
    body: message.body,
    timestamp: message.timestamp,
    dedupeKey: message.dedupeKey,
    bankBalance: message.balance,
    skipAsking: Boolean(recurring) || Boolean(
      rule &&
        !rule.promptCategory &&
        !rule.promptAccount &&
        !rule.promptNote &&
        accountId &&
        (categoryId || type === 'income'),
    ),
  };
}

/** Saves the payment. Unknown details get safe defaults that can be edited later. */
export async function savePayment(payment: PendingUpiImport, corrected = false) {
  const { categories } = store.getState().app;
  const expense = payment.type === 'expense';
  const category = expense
    ? (categories.find((c) => c.id === payment.categoryId) ??
      categories.find((c) => c.name.toLowerCase() === 'other'))
    : undefined;

  await store
    .dispatch(
      addTransaction({
        id: payment.id,
        createdAt: new Date(payment.timestamp).toISOString(),
        merchant: payment.name.trim() || (expense ? 'Payment from SMS' : 'Income'),
        amount: expense ? -Math.abs(payment.amount) : Math.abs(payment.amount),
        type: payment.type,
        icon: expense ? (category?.icon ?? 'payments') : payment.salary ? SALARY_ICON : 'arrow_downward',
        iconColor: expense ? 'white' : 'secondary',
        categoryId: category?.id,
        accountId: payment.accountId,
        paymentMethod: payment.paymentMethod,
        personId: payment.personId,
        smsName: payment.smsName,
        salary: payment.salary,
        correctedAt: corrected && payment.smsName ? new Date().toISOString() : undefined,
      }),
    )
    .unwrap();
  if (payment.recurringRuleId && payment.recurringDueAt) {
    await store
      .dispatch(
        settleRecurringWith({
          transactionId: payment.id,
          ruleId: payment.recurringRuleId,
          dueAt: payment.recurringDueAt,
        }),
      )
      .unwrap();
  }
  if (payment.bankBalance !== undefined && payment.accountId) {
    await rememberBankBalance(payment.accountId, payment.bankBalance, new Date(payment.timestamp));
  }
  await finish(payment);
}

/** Keeps the balance the bank's message gave, to compare with SpendIt's. */
async function rememberBankBalance(accountId: string, amount: number, at: Date) {
  const { accounts, transactions } = store.getState().app;
  const account = accounts.find((a) => a.id === accountId);
  const next = account && withBankBalance(account, transactions, amount, at);
  if (next) await store.dispatch(updateAccount(next)).unwrap();
}

/** Forgets the message without saving, for texts that weren't a payment. */
export async function ignorePayment(payment: PendingUpiImport) {
  await finish(payment);
}

async function finish({ id, dedupeKey }: { id: string; dedupeKey: string }) {
  await store.dispatch(markSmsProcessed(dedupeKey)).unwrap();
  await finishUpiSms(id);
  if (store.getState().app.pendingUpiImport?.id === id) store.dispatch(clearPendingUpiImport());
}

export function announcePayment(payment: PendingUpiImport) {
  const { currency } = store.getState().app.settings;
  announceSaved({
    id: payment.id,
    message: `Added ${formatCurrency(payment.amount, currency)}${payment.name ? `, ${payment.name}` : ''}`,
  });
}

/** Links the message to an entry that was typed by hand or came from a recurring payment. */
async function matchExisting(payment: PendingUpiImport): Promise<boolean> {
  const { app } = store.getState();
  const existing = findAlreadyAdded(payment, app);
  if (!existing) return false;
  await store.dispatch(updateTransaction({ ...existing, smsId: payment.id })).unwrap();
  await finish(payment);
  announceSaved({
    id: existing.id,
    message: `Already had ${formatCurrency(payment.amount, app.settings.currency)}, ${existing.merchant}`,
    action: {
      label: 'Add anyway',
      run: () => void savePayment(payment).then(() => announcePayment(payment)),
    },
  });
  return true;
}

const MOVES: Record<MoveKind, { name: string; done: string }> = {
  card_bill: { name: 'Card bill', done: 'card bill' },
  atm: { name: 'Cash from ATM', done: 'taken out in cash' },
  transfer: { name: 'Between my accounts', done: 'moved' },
};

/** Where the money left and arrived, as far as the app has those accounts. */
function findMoveAccounts(
  kind: MoveKind,
  message: UpiSmsMessage,
  other: Transaction | undefined,
  accounts: Account[],
): { fromAccountId?: string; toAccountId?: string } {
  const pair =
    message.pairSender === undefined
      ? undefined
      : { sender: message.pairSender, body: message.pairBody ?? '' };
  const [out, into] = message.type === 'expense' ? [message, pair] : [pair, message];
  const banks = accounts.filter((a) => a.type !== 'credit' && a.type !== 'cash');
  const inBank = (text?: SmsText) => (text ? findByName(text, banks)?.id : undefined);
  const saved = other?.fromAccountId ?? (other?.type === 'expense' ? other.accountId : undefined);

  if (kind === 'card_bill') {
    const cards = accounts.filter((a) => a.type === 'credit');
    // Without an account for the card, its purchases already came off another account.
    if (cards.length === 0) return {};
    const named = [into, out].map((text) => text && findByName(text, cards)?.id).find(Boolean);
    return {
      fromAccountId: inBank(out) ?? saved ?? (out && banks.length === 1 ? banks[0]!.id : undefined),
      toAccountId: named ?? (cards.length === 1 ? cards[0]!.id : undefined),
    };
  }
  if (kind === 'atm') {
    return {
      fromAccountId: inBank(out) ?? banks[0]?.id,
      toAccountId: accounts.find((a) => a.type === 'cash')?.id,
    };
  }
  const toAccountId = inBank(into) ?? (other?.type === 'income' ? other.accountId : undefined);
  const fromAccountId = inBank(out) ?? (saved === toAccountId ? undefined : saved);
  // Two accounts at one bank that the app has as one: nothing changes there.
  return fromAccountId === toAccountId ? {} : { fromAccountId, toAccountId };
}

/** Saves a card bill, cash withdrawal or transfer to yourself as a transfer. */
async function importMove(message: UpiSmsMessage, kind: MoveKind) {
  const { app } = store.getState();
  const at = new Date(message.timestamp);
  const other = message.pairId
    ? app.transactions.find((tx) => tx.id === message.pairId || tx.smsId === message.pairId)
    : undefined;
  const asked = app.pendingUpiImport?.id === message.pairId ? app.pendingUpiImport : undefined;
  // Still being asked about, or waiting for that.
  if (message.pairId && !other) {
    await finishUpiSms(message.pairId);
    if (asked) store.dispatch(clearPendingUpiImport());
  }
  if (kind === 'card_bill') {
    const bills = app.settings.cardBills ?? [];
    // The first of two messages already did this if it knew it was a card bill.
    const counted = other?.type === 'transfer';
    const next = counted
      ? bills
      : payCardBill(bills, message.amount, `${message.body} ${message.pairBody ?? ''}`);
    if (next !== bills) await store.dispatch(updateSettings({ cardBills: next })).unwrap();
  }
  if (other && !isFromSms(other)) {
    // Typed by hand, so it already says what it was.
    await finish(message);
    return;
  }

  const typed = app.transactions.find(
    (tx) =>
      tx.type === 'transfer' &&
      !isFromSms(tx) &&
      !tx.smsId &&
      !tx.settlesDebt &&
      Math.abs(tx.amount - message.amount) < 0.005 &&
      daysBetween(new Date(tx.createdAt), at) === 0,
  );
  if (typed) {
    await store.dispatch(updateTransaction({ ...typed, smsId: message.id })).unwrap();
    if (other) await store.dispatch(deleteTransaction(other.id)).unwrap();
    await finish(message);
    return;
  }

  const move = {
    type: 'transfer' as const,
    amount: message.amount,
    icon: 'swap_horiz',
    iconColor: 'primary' as const,
    merchant: other?.correctedAt ? other.merchant : MOVES[kind].name,
    ...findMoveAccounts(kind, message, other, app.accounts),
  };
  if (other) {
    await store
      .dispatch(
        updateTransaction({
          ...other,
          ...move,
          accountId: undefined,
          categoryId: undefined,
          personId: undefined,
          paymentMethod: undefined,
          splits: undefined,
          refundKind: undefined,
          refundLinks: undefined,
        }),
      )
      .unwrap();
  } else {
    await store
      .dispatch(addTransaction({ id: message.id, createdAt: at.toISOString(), ...move }))
      .unwrap();
  }
  await finish(message);
  if (!message.askName) return;

  const undo = async () => {
    if (other) {
      await store.dispatch(updateTransaction(other)).unwrap();
      if (kind === 'transfer') await savePayment(guessDetails(message, store.getState().app));
      return;
    }
    await store.dispatch(deleteTransaction(message.id)).unwrap();
    if (asked) await savePayment(asked);
    // The card's own message only confirms the payment that was asked about.
    if (asked && kind === 'card_bill') return;
    await savePayment(guessDetails(message, store.getState().app));
  };
  const wasPayment = other
    ? other.type !== 'transfer'
    : Boolean(asked) || message.type === 'expense';
  announceSaved({
    id: other?.id ?? message.id,
    message: `${formatCurrency(message.amount, app.settings.currency)} ${MOVES[kind].done}, not spending`,
    action: wasPayment ? { label: 'Count it', run: () => void undo() } : undefined,
  });
}

async function importCardDue({ id, dedupeKey, name, amount, dueOn }: CardDueMessage) {
  const bills = store.getState().app.settings.cardBills ?? [];
  const cardBills = putCardBill(bills, { id: name.toLowerCase(), name, amount, dueOn });
  await store.dispatch(updateSettings({ cardBills })).unwrap();
  await finish({ id, dedupeKey });
}

async function importQueued() {
  for (const message of await getQueuedUpiSms()) {
    const { app } = store.getState();
    if (
      app.processedSmsKeys.includes(message.dedupeKey) ||
      app.transactions.some((tx) => tx.id === message.id)
    ) {
      await finish(message);
      continue;
    }
    if (message.kind === 'card_due') {
      await importCardDue(message);
      continue;
    }
    if (message.kind && message.kind !== 'payment') {
      await importMove(message, message.kind);
      continue;
    }
    await addBankAccount(message);
    const payment = guessDetails(message, store.getState().app);
    if (await matchExisting(payment)) continue;
    if (message.askName && app.settings.smsImportMode === 'confirm' && !payment.skipAsking) {
      // One question at a time. The others wait in the queue.
      if (!app.pendingUpiImport) await store.dispatch(setPendingUpiImport(payment));
      continue;
    }
    await savePayment(payment);
    // Payments that came in while the app was closed already had a notification.
    if (message.askName) announcePayment(payment);
  }
  await applyNotificationEdits();
}

/** A category picked on a notification is kept this long, waiting for its payment. */
const EDIT_DAYS = 30;

/** Categories picked on payment notifications while the app was closed. */
async function applyNotificationEdits() {
  for (const edit of await getNotificationEdits()) {
    const { transactions, categories } = store.getState().app;
    const tx = transactions.find((t) => t.id === edit.id);
    const category = categories.find((c) => c.id === edit.categoryId);
    if (!tx) {
      // Its payment is still in the queue, waiting for a question to be answered.
      if (Date.now() - edit.at > EDIT_DAYS * 86_400_000) await finishNotificationEdit(edit.id);
      continue;
    }
    if (category && tx.type === 'expense' && tx.categoryId !== category.id) {
      // Changing it by hand this way also teaches the category for next time.
      await store
        .dispatch(updateTransaction({ ...tx, categoryId: category.id, icon: category.icon }))
        .unwrap();
    }
    await finishNotificationEdit(edit.id);
  }
}

let running: Promise<void> = Promise.resolve();

/** Brings in payments Android has read from messages. Runs one at a time. */
export function importSms(): Promise<void> {
  running = running.then(importQueued).catch((error) => {
    // Nothing is lost: unfinished payments stay queued for the next try.
    console.warn('[sms-import] failed', error);
  });
  return running;
}

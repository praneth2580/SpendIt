import type { UpiSmsMessage } from '../plugins/upi-sms';
import { store } from '../store';
import {
  addTransaction,
  clearPendingUpiImport,
  markSmsProcessed,
  setPendingUpiImport,
  updateTransaction,
} from '../store/appSlice';
import type { Account, AppDataState, PendingUpiImport } from '../store/types';
import { findAlreadyAdded } from './duplicates';
import { applyNoteTemplate, findMatchingRule } from './extractionRules';
import { formatCurrency } from './format';
import { announceSaved } from './savedToast';
import { finishUpiSms, getQueuedUpiSms } from './upiSms';
import { findCategoryForNote } from './usage';

/** "SBI savings" for a message from "AD-SBIINB" or one that mentions SBI. */
function findAccount(message: UpiSmsMessage, accounts: Account[]): Account | undefined {
  const sender = message.sender.toLowerCase();
  const words = new Set(message.body.toLowerCase().split(/[^a-z0-9]+/));
  const names = accounts.map((account) => ({
    account,
    first: account.name.trim().toLowerCase().split(/\s+/)[0] ?? '',
  }));
  const usable = names.filter(({ first }) => first.length >= 3);
  return (
    usable.find(({ first }) => sender.includes(first)) ??
    usable.find(({ first }) => words.has(first))
  )?.account;
}

/** Fills in what the message, the rules and earlier entries tell us. */
export function guessDetails(
  message: UpiSmsMessage,
  state: Pick<AppDataState, 'accounts' | 'categories' | 'transactions' | 'extractionRules'>,
): PendingUpiImport {
  const { accounts, categories, transactions, extractionRules } = state;
  const rule = findMatchingRule(
    { sender: message.sender, body: message.body, merchant: message.name, type: message.type },
    extractionRules,
  );
  const type = rule && rule.transactionType !== 'any' ? rule.transactionType : message.type;
  const name = rule ? applyNoteTemplate(rule.noteTemplate, message.name).trim() : message.name;
  const known = (id: string | undefined, list: { id: string }[]) =>
    list.some((item) => item.id === id) ? id : undefined;

  const accountId =
    known(rule?.accountId, accounts) ??
    findAccount(message, accounts)?.id ??
    known(transactions.find((tx) => tx.paymentMethod === message.method)?.accountId, accounts) ??
    known(transactions.find((tx) => tx.accountId)?.accountId, accounts) ??
    accounts[0]?.id;
  const categoryId =
    type === 'expense'
      ? (known(rule?.categoryId, categories) ??
        known(findCategoryForNote(name, transactions), categories))
      : undefined;

  return {
    id: message.id,
    amount: message.amount,
    type,
    name,
    categoryId,
    accountId,
    paymentMethod: message.method,
    body: message.body,
    timestamp: message.timestamp,
    dedupeKey: message.dedupeKey,
    skipAsking: Boolean(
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
export async function savePayment(payment: PendingUpiImport) {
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
        icon: expense ? (category?.icon ?? 'payments') : 'arrow_downward',
        iconColor: expense ? 'white' : 'secondary',
        categoryId: category?.id,
        accountId: payment.accountId,
        paymentMethod: payment.paymentMethod,
      }),
    )
    .unwrap();
  await finish(payment);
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
    const payment = guessDetails(message, app);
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

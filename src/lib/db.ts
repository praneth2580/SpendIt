import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  Account,
  AppSettings,
  Budget,
  Category,
  ExtractionRule,
  Goal,
  Investment,
  Loan,
  Person,
  RecurringRule,
  Transaction,
} from '../store/types';
import { DEFAULT_EXTRACTION_RULES } from './extractionRuleTemplates';
import { processRecurringRules } from './recurring';
import { buildBudgetsFromLegacy, sortBudgets } from './budgets';
import { sortPeople } from './people';
import {
  buildDefaultBudgets,
  DEFAULT_ACCOUNTS,
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  DEFAULT_TRANSACTIONS,
} from './seed';
import type { PendingRecurringInstance } from '../store/types';
import { setMonthStartDay } from './month';
import { withRollover } from './rollover';

const MAX_SMS_DEDUPE_KEYS = 500;
/** Meta record with when each record last changed on this phone, for sync */
const SYNC_CLOCK_KEY = 'syncClock';
/** Meta record with today's mutual fund NAVs from AMFI, so search works offline */
const NAV_CACHE_KEY = 'navCache';
/** Belong to this phone, not to the data, so backups leave them out */
const DEVICE_META = [SYNC_CLOCK_KEY, NAV_CACHE_KEY];

/** A photo of a receipt. Kept on this device and in backups. */
export interface Receipt {
  id: string;
  transactionId: string;
  /** Image type, e.g. image/jpeg */
  type: string;
  data: Blob;
  createdAt: string;
}

interface SpendtDB extends DBSchema {
  transactions: {
    key: string;
    value: Transaction;
    indexes: { 'by-createdAt': string };
  };
  recurringRules: {
    key: string;
    value: RecurringRule;
  };
  categories: {
    key: string;
    value: Category;
  };
  accounts: {
    key: string;
    value: Account;
  };
  budgets: {
    key: string;
    value: Budget;
  };
  people: {
    key: string;
    value: Person;
  };
  settings: {
    key: string;
    value: AppSettings & { key: 'app' };
  };
  meta: {
    key: string;
    value: {
      key: string;
      seeded?: boolean;
      keys?: string[];
      /** syncClock: when each record last changed, for sync (lib/cloudSync) */
      clock?: unknown;
      /** navCache: AMFI NAVs (lib/nav) */
      nav?: unknown;
    };
  };
  extractionRules: {
    key: string;
    value: ExtractionRule;
  };
  goals: {
    key: string;
    value: Goal;
  };
  loans: {
    key: string;
    value: Loan;
  };
  investments: {
    key: string;
    value: Investment;
  };
  receipts: {
    key: string;
    value: Receipt;
    indexes: { 'by-transaction': string };
  };
}

const DB_NAME = 'spendt';
const DB_VERSION = 11;

let dbPromise: Promise<IDBPDatabase<SpendtDB>> | null = null;

function ensureAllStores(db: IDBPDatabase<SpendtDB>) {
  if (!db.objectStoreNames.contains('transactions')) {
    const transactionStore = db.createObjectStore('transactions', { keyPath: 'id' });
    transactionStore.createIndex('by-createdAt', 'createdAt');
  }

  if (!db.objectStoreNames.contains('recurringRules')) {
    db.createObjectStore('recurringRules', { keyPath: 'id' });
  }

  if (!db.objectStoreNames.contains('categories')) {
    db.createObjectStore('categories', { keyPath: 'id' });
  }

  if (!db.objectStoreNames.contains('settings')) {
    db.createObjectStore('settings', { keyPath: 'key' });
  }

  if (!db.objectStoreNames.contains('meta')) {
    db.createObjectStore('meta', { keyPath: 'key' });
  }

  if (!db.objectStoreNames.contains('accounts')) {
    db.createObjectStore('accounts', { keyPath: 'id' });
  }

  if (!db.objectStoreNames.contains('extractionRules')) {
    db.createObjectStore('extractionRules', { keyPath: 'id' });
  }

  if (!db.objectStoreNames.contains('budgets')) {
    db.createObjectStore('budgets', { keyPath: 'id' });
  }

  if (!db.objectStoreNames.contains('people')) {
    db.createObjectStore('people', { keyPath: 'id' });
  }

  if (!db.objectStoreNames.contains('goals')) {
    db.createObjectStore('goals', { keyPath: 'id' });
  }

  if (!db.objectStoreNames.contains('loans')) {
    db.createObjectStore('loans', { keyPath: 'id' });
  }

  if (!db.objectStoreNames.contains('investments')) {
    db.createObjectStore('investments', { keyPath: 'id' });
  }

  if (!db.objectStoreNames.contains('receipts')) {
    const receipts = db.createObjectStore('receipts', { keyPath: 'id' });
    receipts.createIndex('by-transaction', 'transactionId');
  }
}

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<SpendtDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        ensureAllStores(db);
      },
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });
  }

  return dbPromise;
}

function hasExtractionRulesStore(db: IDBPDatabase<SpendtDB>) {
  return db.objectStoreNames.contains('extractionRules');
}

function hasBudgetsStore(db: IDBPDatabase<SpendtDB>) {
  return db.objectStoreNames.contains('budgets');
}

async function ensureSeeded(db: IDBPDatabase<SpendtDB>) {
  const meta = await db.get('meta', 'seed');
  if (meta?.seeded) return;

  const storeNames: Array<
    | 'transactions'
    | 'categories'
    | 'accounts'
    | 'settings'
    | 'meta'
    | 'extractionRules'
    | 'budgets'
  > = ['transactions', 'categories', 'accounts', 'settings', 'meta'];
  if (hasExtractionRulesStore(db)) storeNames.push('extractionRules');
  if (hasBudgetsStore(db)) storeNames.push('budgets');

  const tx = db.transaction(storeNames, 'readwrite');
  // Checked again inside the transaction, in case another load got here first.
  if ((await tx.objectStore('meta').get('seed'))?.seeded) {
    await tx.done;
    return;
  }

  for (const transaction of DEFAULT_TRANSACTIONS) {
    await tx.objectStore('transactions').put(transaction);
  }

  for (const category of DEFAULT_CATEGORIES) {
    await tx.objectStore('categories').put(category);
  }

  for (const account of DEFAULT_ACCOUNTS) {
    await tx.objectStore('accounts').put(account);
  }

  if (hasExtractionRulesStore(db)) {
    for (const rule of DEFAULT_EXTRACTION_RULES) {
      await tx.objectStore('extractionRules').put(rule);
    }
  }

  if (hasBudgetsStore(db)) {
    for (const budget of buildDefaultBudgets()) {
      await tx.objectStore('budgets').put(budget);
    }
  }

  await tx.objectStore('settings').put({ key: 'app', ...DEFAULT_SETTINGS });
  await tx.objectStore('meta').put({ key: 'seed', seeded: true });
  if (hasBudgetsStore(db)) {
    await tx.objectStore('meta').put({ key: 'budgetsMigrated', seeded: true });
  }
  await tx.done;
}

async function ensureDefaultExtractionRules(db: IDBPDatabase<SpendtDB>) {
  if (!hasExtractionRulesStore(db)) return;

  const count = await db.count('extractionRules');
  if (count > 0) return;

  const tx = db.transaction('extractionRules', 'readwrite');
  for (const rule of DEFAULT_EXTRACTION_RULES) {
    await tx.store.put(rule);
  }
  await tx.done;
}

async function ensureAccounts(db: IDBPDatabase<SpendtDB>) {
  const accounts = await db.getAll('accounts');
  if (accounts.length > 0) return;

  const tx = db.transaction('accounts', 'readwrite');
  for (const account of DEFAULT_ACCOUNTS) {
    await tx.store.put(account);
  }
  await tx.done;
}

/** Migrate legacy monthlyBudget + category.budget into Budget entities once. */
async function ensureBudgetsMigrated(
  db: IDBPDatabase<SpendtDB>,
  settings: AppSettings,
  categories: Category[],
): Promise<Budget[]> {
  if (!hasBudgetsStore(db)) return [];

  const existing = await db.getAll('budgets');
  if (existing.length > 0) {
    const meta = await db.get('meta', 'budgetsMigrated');
    if (!meta?.seeded) {
      await db.put('meta', { key: 'budgetsMigrated', seeded: true });
    }
    // Budgets saved before rollover worked start counting now.
    const started = existing.map((budget) =>
      budget.rolloverEnabled && !budget.rolloverFrom ? withRollover(budget, undefined, []) : budget,
    );
    for (const budget of started) if (!existing.includes(budget)) await db.put('budgets', budget);
    return sortBudgets(started);
  }

  const migrated = buildBudgetsFromLegacy({ settings, categories });
  // One transaction for checking and writing, so loading twice at once can't add them twice.
  const tx = db.transaction(['budgets', 'meta'], 'readwrite');
  const done = await tx.objectStore('meta').get('budgetsMigrated');
  if (done?.seeded) {
    const saved = await tx.objectStore('budgets').getAll();
    await tx.done;
    return sortBudgets(saved);
  }
  for (const budget of migrated) await tx.objectStore('budgets').put(budget);
  await tx.objectStore('meta').put({ key: 'budgetsMigrated', seeded: true });
  await tx.done;
  return sortBudgets(migrated);
}

export async function loadPersistedData() {
  const db = await getDb();
  await ensureSeeded(db);
  await ensureAccounts(db);
  await ensureDefaultExtractionRules(db);

  let extractionRules: ExtractionRule[] = [];
  try {
    extractionRules = await db.getAll('extractionRules');
  } catch {
    // ignore — store may not exist on older DBs
  }

  const [transactionsRaw, categoriesRaw, accounts, settingsRecord, recurringRules, people, goals, loans, investments] = await Promise.all([
    db.getAllFromIndex('transactions', 'by-createdAt'),
    db.getAll('categories'),
    db.getAll('accounts'),
    db.get('settings', 'app'),
    db.getAll('recurringRules'),
    db.getAll('people'),
    db.getAll('goals'),
    db.getAll('loans'),
    db.getAll('investments'),
  ]);

  const categories: Category[] = categoriesRaw.map((c) => ({
    ...c,
    budgetEnabled: c.budgetEnabled ?? true,
    rolloverEnabled: c.rolloverEnabled ?? false,
  }));

  const transactions: Transaction[] = transactionsRaw.map((tx) => {
    const type = tx.type ?? (tx.amount >= 0 ? 'income' : 'expense');
    if (type === 'transfer') {
      return {
        ...tx,
        type: 'transfer',
        amount: Math.abs(tx.amount),
        accountId: undefined,
        categoryId: undefined,
      };
    }
    if (type === 'expense') {
      return { ...tx, type: 'expense', amount: -Math.abs(tx.amount), fromAccountId: undefined, toAccountId: undefined };
    }
    return { ...tx, type: 'income', amount: Math.abs(tx.amount), categoryId: undefined, fromAccountId: undefined, toAccountId: undefined };
  });

  transactions.sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const settings = settingsRecord ?? { key: 'app' as const, ...DEFAULT_SETTINGS };
  const normalizedSettings = {
    currency: settings.currency,
    theme: settings.theme,
    monthlyBudget: settings.monthlyBudget,
    startingNetWorth: settings.startingNetWorth,
    netWorthChangePercent: settings.netWorthChangePercent,
    smsAutoImport: settings.smsAutoImport ?? DEFAULT_SETTINGS.smsAutoImport,
    smsImportMode: settings.smsImportMode ?? DEFAULT_SETTINGS.smsImportMode,
    recurringApplyMode:
      settings.recurringApplyMode ?? DEFAULT_SETTINGS.recurringApplyMode,
    recurringMatchWindowDays:
      settings.recurringMatchWindowDays ?? DEFAULT_SETTINGS.recurringMatchWindowDays,
    recurringAmountTolerancePercent:
      settings.recurringAmountTolerancePercent ??
      DEFAULT_SETTINGS.recurringAmountTolerancePercent,
    monthStartDay: settings.monthStartDay,
    cardBills: settings.cardBills,
    hiddenSuggestions: settings.hiddenSuggestions,
    billReminderDays: settings.billReminderDays,
  };
  setMonthStartDay(normalizedSettings.monthStartDay);

  const budgets = await ensureBudgetsMigrated(db, normalizedSettings, categories);

  const sortedRules = recurringRules.sort(
    (a, b) => new Date(a.nextRunAt).getTime() - new Date(b.nextRunAt).getTime(),
  );

  const recurringResult = processRecurringRules(
    sortedRules,
    transactions,
    normalizedSettings,
    new Date(),
    new Set(),
  );

  const pendingRecurring: PendingRecurringInstance[] = recurringResult.pending;

  if (
    recurringResult.newTransactions.length > 0 ||
    recurringResult.updatedTransactionIds.length > 0 ||
    recurringResult.recurringRules.some(
      (r, i) => r.nextRunAt !== sortedRules[i]?.nextRunAt || r.active !== sortedRules[i]?.active,
    )
  ) {
    const persistTx = db.transaction(['transactions', 'recurringRules'], 'readwrite');
    for (const tx of recurringResult.newTransactions) {
      await persistTx.objectStore('transactions').put(tx);
    }
    for (const id of recurringResult.updatedTransactionIds) {
      const tx = recurringResult.transactions.find((t) => t.id === id);
      if (tx) await persistTx.objectStore('transactions').put(tx);
    }
    for (const rule of recurringResult.recurringRules) {
      await persistTx.objectStore('recurringRules').put(rule);
    }
    await persistTx.done;
  }

  const smsKeysRecord = await db.get('meta', 'smsDedupe');
  const processedSmsKeys = smsKeysRecord?.keys ?? [];

  return {
    transactions: recurringResult.transactions,
    categories,
    accounts,
    people: sortPeople(people),
    budgets,
    settings: normalizedSettings,
    processedSmsKeys,
    extractionRules: extractionRules.sort((a, b) => a.priority - b.priority),
    recurringRules: recurringResult.recurringRules,
    pendingRecurring,
    goals: sortByCreated(goals),
    loans: sortByCreated(loans),
    investments: sortByCreated(investments),
  };
}

export function sortByCreated<T extends { createdAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function saveExtractionRules(rules: ExtractionRule[]) {
  const db = await getDb();
  if (!hasExtractionRulesStore(db)) return;
  const tx = db.transaction('extractionRules', 'readwrite');
  await tx.store.clear();
  for (const rule of rules) {
    await tx.store.put(rule);
  }
  await tx.done;
}

export async function loadSmsDedupeKeys(): Promise<string[]> {
  const db = await getDb();
  const record = await db.get('meta', 'smsDedupe');
  return record?.keys ?? [];
}

export async function saveSmsDedupeKeys(keys: string[]) {
  const db = await getDb();
  const trimmed = keys.slice(-MAX_SMS_DEDUPE_KEYS);
  await db.put('meta', { key: 'smsDedupe', keys: trimmed });
}

export async function saveTransaction(transaction: Transaction) {
  const db = await getDb();
  await db.put('transactions', transaction);
}

export async function saveTransactions(transactions: Transaction[]) {
  if (transactions.length === 0) return;
  const db = await getDb();
  const tx = db.transaction('transactions', 'readwrite');
  await Promise.all([...transactions.map((t) => tx.store.put(t)), tx.done]);
}

export async function savePerson(person: Person) {
  const db = await getDb();
  await db.put('people', person);
}

/** Delete a person and save the transactions they were removed from, atomically. */
export async function deleteStoredPerson(id: string, updatedTransactions: Transaction[]) {
  const db = await getDb();
  const tx = db.transaction(['people', 'transactions'], 'readwrite');
  await Promise.all([
    tx.objectStore('people').delete(id),
    ...updatedTransactions.map((t) => tx.objectStore('transactions').put(t)),
    tx.done,
  ]);
}

export async function deleteStoredTransaction(id: string) {
  const db = await getDb();
  await db.delete('transactions', id);
}

export async function saveCategory(category: Category) {
  const db = await getDb();
  await db.put('categories', category);
}

export async function saveAllCategories(categories: Category[]) {
  const db = await getDb();
  const tx = db.transaction('categories', 'readwrite');
  await Promise.all([
    ...categories.map((category) => tx.store.put(category)),
    tx.done,
  ]);
}

export async function saveAccount(account: Account) {
  const db = await getDb();
  await db.put('accounts', account);
}

export async function saveSettings(settings: AppSettings) {
  const db = await getDb();
  await db.put('settings', { key: 'app', ...settings });
}

export async function saveRecurringRule(rule: RecurringRule) {
  const db = await getDb();
  await db.put('recurringRules', rule);
}

export async function deleteRecurringRule(id: string) {
  const db = await getDb();
  await db.delete('recurringRules', id);
}

export async function saveBudget(budget: Budget) {
  const db = await getDb();
  if (!hasBudgetsStore(db)) return;
  await db.put('budgets', budget);
}

export async function deleteStoredBudget(id: string) {
  const db = await getDb();
  if (!hasBudgetsStore(db)) return;
  await db.delete('budgets', id);
}

export async function saveGoal(goal: Goal) {
  const db = await getDb();
  await db.put('goals', goal);
}

export async function deleteStoredGoal(id: string) {
  const db = await getDb();
  await db.delete('goals', id);
}

export async function saveLoan(loan: Loan) {
  const db = await getDb();
  await db.put('loans', loan);
}

export async function deleteStoredLoan(id: string) {
  const db = await getDb();
  await db.delete('loans', id);
}

export async function saveInvestment(investment: Investment) {
  const db = await getDb();
  await db.put('investments', investment);
}

export async function deleteStoredInvestment(id: string) {
  const db = await getDb();
  await db.delete('investments', id);
}

export async function loadNavCache(): Promise<unknown> {
  const db = await getDb();
  return (await db.get('meta', NAV_CACHE_KEY))?.nav;
}

export async function saveNavCache(nav: unknown) {
  const db = await getDb();
  await db.put('meta', { key: NAV_CACHE_KEY, nav });
}

export async function loadReceipts(transactionId: string): Promise<Receipt[]> {
  const db = await getDb();
  return sortByCreated(await db.getAllFromIndex('receipts', 'by-transaction', transactionId));
}

export async function saveReceipt(receipt: Receipt) {
  const db = await getDb();
  await db.put('receipts', receipt);
}

export async function deleteStoredReceipt(id: string) {
  const db = await getDb();
  await db.delete('receipts', id);
}

export async function deleteReceiptsOf(transactionIds: string[]) {
  const db = await getDb();
  const tx = db.transaction('receipts', 'readwrite');
  for (const transactionId of transactionIds) {
    for (const key of await tx.store.index('by-transaction').getAllKeys(transactionId)) {
      await tx.store.delete(key);
    }
  }
  await tx.done;
}

/** Ids of transactions that have a photo, to mark them in lists. */
export async function loadTransactionIdsWithReceipts(): Promise<Set<string>> {
  const db = await getDb();
  const ids = new Set<string>();
  let cursor = await db
    .transaction('receipts')
    .store.index('by-transaction')
    .openKeyCursor(null, 'nextunique');
  while (cursor) {
    ids.add(cursor.key);
    cursor = await cursor.continue();
  }
  return ids;
}

/** A receipt in a backup file, where the picture is written out as text. */
type BackupReceipt = Omit<Receipt, 'data'> & { dataUrl: string };

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('Could not read a photo'));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl: string): Blob | undefined {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(dataUrl);
  if (!match) return undefined;
  const bytes = atob(match[2]!);
  const array = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) array[i] = bytes.charCodeAt(i);
  return new Blob([array], { type: match[1] });
}

export type SpendtBackupV1 = {
  schemaVersion: 1;
  exportedAt: string;
  db: { name: string; version: number };
  data: {
    settings: (AppSettings & { key: 'app' }) | null;
    accounts: Account[];
    categories: Category[];
    transactions: Transaction[];
    extractionRules: ExtractionRule[];
    recurringRules: RecurringRule[];
    budgets?: Budget[];
    people?: Person[];
    goals?: Goal[];
    loans?: Loan[];
    investments?: Investment[];
    receipts?: BackupReceipt[];
    meta: Array<{ key: string; seeded?: boolean; keys?: string[] }>;
  };
};

export async function exportFullDatabase(): Promise<SpendtBackupV1> {
  const db = await getDb();
  const [settings, accounts, categories, transactions, extractionRules, recurringRules, budgets, people, meta, goals, loans, receipts, investments] =
    await Promise.all([
      db.get('settings', 'app'),
      db.getAll('accounts'),
      db.getAll('categories'),
      db.getAllFromIndex('transactions', 'by-createdAt'),
      (async () => {
        try {
          return await db.getAll('extractionRules');
        } catch {
          return [];
        }
      })(),
      db.getAll('recurringRules'),
      (async () => {
        try {
          return hasBudgetsStore(db) ? await db.getAll('budgets') : [];
        } catch {
          return [];
        }
      })(),
      db.getAll('people'),
      db.getAll('meta'),
      db.getAll('goals'),
      db.getAll('loans'),
      db.getAll('receipts'),
      db.getAll('investments'),
    ]);

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    db: { name: DB_NAME, version: DB_VERSION },
    data: {
      settings: settings ?? null,
      accounts,
      categories,
      transactions,
      extractionRules,
      recurringRules,
      budgets,
      people,
      goals,
      loans,
      investments,
      receipts: await Promise.all(
        receipts.map(async ({ data, ...receipt }) => ({
          ...receipt,
          dataUrl: await blobToDataUrl(data),
        })),
      ),
      meta: meta.filter((m) => !DEVICE_META.includes(m.key)),
    },
  };
}

/** Checked before anything is replaced, so a wrong file can't empty the app. */
export function isValidBackup(value: unknown): value is SpendtBackupV1 {
  const backup = value as Partial<SpendtBackupV1> | null;
  const data = backup?.data as Record<string, unknown> | undefined;
  if (backup?.schemaVersion !== 1 || !data || typeof data !== 'object') return false;
  const listOfItems = (name: string) =>
    Array.isArray(data[name]) &&
    (data[name] as { id?: unknown }[]).every((item) => typeof item?.id === 'string');
  return ['accounts', 'categories', 'transactions'].every(listOfItems);
}

export async function restoreFullDatabase(backup: SpendtBackupV1): Promise<void> {
  if (!isValidBackup(backup)) throw new Error('This file isn’t a valid SpendIt backup.');
  const db = await getDb();

  const storeNames: Array<
    | 'transactions'
    | 'categories'
    | 'accounts'
    | 'settings'
    | 'meta'
    | 'extractionRules'
    | 'recurringRules'
    | 'budgets'
    | 'people'
    | 'goals'
    | 'loans'
    | 'investments'
    | 'receipts'
  > = [
    'transactions',
    'categories',
    'accounts',
    'settings',
    'meta',
    'recurringRules',
    'people',
    'goals',
    'loans',
    'investments',
    'receipts',
  ];
  if (hasExtractionRulesStore(db)) storeNames.push('extractionRules');
  if (hasBudgetsStore(db)) storeNames.push('budgets');

  // Turned back into pictures first, since the transaction below can't wait for anything else.
  const receipts = (backup.data.receipts ?? []).flatMap(({ dataUrl, ...receipt }) => {
    const data = typeof dataUrl === 'string' ? dataUrlToBlob(dataUrl) : undefined;
    return data ? [{ ...receipt, data }] : [];
  });

  const tx = db.transaction(storeNames, 'readwrite');
  await Promise.all(storeNames.map((name) => tx.objectStore(name).clear()));

  const data = backup.data;
  if (data.settings) {
    await tx.objectStore('settings').put(data.settings);
  } else {
    await tx.objectStore('settings').put({ key: 'app', ...DEFAULT_SETTINGS });
  }

  for (const a of data.accounts ?? []) {
    await tx.objectStore('accounts').put(a);
  }
  for (const c of data.categories ?? []) {
    await tx.objectStore('categories').put(c);
  }
  for (const t of data.transactions ?? []) {
    await tx.objectStore('transactions').put(t);
  }
  for (const r of data.recurringRules ?? []) {
    await tx.objectStore('recurringRules').put(r);
  }
  if (hasExtractionRulesStore(db)) {
    for (const r of data.extractionRules ?? []) {
      await tx.objectStore('extractionRules').put(r);
    }
  }
  if (hasBudgetsStore(db)) {
    for (const b of data.budgets ?? []) {
      await tx.objectStore('budgets').put(b);
    }
  }

  for (const p of data.people ?? []) {
    await tx.objectStore('people').put(p);
  }
  for (const g of data.goals ?? []) {
    await tx.objectStore('goals').put(g);
  }
  for (const l of data.loans ?? []) {
    await tx.objectStore('loans').put(l);
  }
  for (const i of data.investments ?? []) {
    await tx.objectStore('investments').put(i);
  }
  for (const r of receipts) {
    await tx.objectStore('receipts').put(r);
  }

  for (const m of data.meta ?? []) {
    if (!DEVICE_META.includes(m.key)) await tx.objectStore('meta').put(m);
  }


  if (!(data.meta ?? []).some((m) => m.key === 'seed')) {
    await tx.objectStore('meta').put({ key: 'seed', seeded: true });
  }

  // If backup included budgets (or empty array explicitly), skip re-migration.
  if (hasBudgetsStore(db) && data.budgets != null) {
    await tx.objectStore('meta').put({ key: 'budgetsMigrated', seeded: true });
  } else if (hasBudgetsStore(db)) {
    // Older backups: allow migration on next load.
    await tx.objectStore('meta').delete('budgetsMigrated');
  }

  await tx.done;
}

/** Deletes IndexedDB and resets the connection so the next read re-seeds defaults. */
export async function clearDatabase() {
  const db = await getDb();
  db.close();
  dbPromise = null;
  await deleteDB(DB_NAME);
}

/** Re-run recurring processing and persist (e.g. after confirm/skip). */
export async function persistRecurringProcessResult(
  transactions: Transaction[],
  recurringRules: RecurringRule[],
  settings: AppSettings,
): Promise<{
  transactions: Transaction[];
  recurringRules: RecurringRule[];
  pending: PendingRecurringInstance[];
}> {
  const result = processRecurringRules(recurringRules, transactions, settings);
  const db = await getDb();
  const tx = db.transaction(['transactions', 'recurringRules'], 'readwrite');
  for (const t of result.newTransactions) {
    await tx.objectStore('transactions').put(t);
  }
  for (const id of result.updatedTransactionIds) {
    const row = result.transactions.find((r) => r.id === id);
    if (row) await tx.objectStore('transactions').put(row);
  }
  for (const rule of result.recurringRules) {
    await tx.objectStore('recurringRules').put(rule);
  }
  await tx.done;
  return {
    transactions: result.transactions,
    recurringRules: result.recurringRules,
    pending: result.pending,
  };
}

/** Stores that sync between phones. Settings has one record, "app". Receipt photos don't sync. */
const SYNC_STORES = [
  'transactions',
  'categories',
  'accounts',
  'budgets',
  'people',
  'recurringRules',
  'extractionRules',
  'goals',
  'loans',
  'investments',
  'settings',
] as const;

type SyncStoreName = (typeof SYNC_STORES)[number];

/** Recalculated from transactions, so they would only cause false changes. */
const DERIVED: Partial<Record<SyncStoreName, string[]>> = {
  categories: ['spent'],
  accounts: ['balance'],
  // Each phone decides about its own messages.
  settings: ['smsAutoImport', 'smsImportMode'],
};

function syncStores(db: IDBPDatabase<SpendtDB>): SyncStoreName[] {
  return SYNC_STORES.filter((name) => db.objectStoreNames.contains(name));
}

function withoutDerived(name: SyncStoreName, record: object): Record<string, unknown> {
  const copy = { ...record } as Record<string, unknown>;
  for (const field of DERIVED[name] ?? []) delete copy[field];
  return copy;
}

/** Every synced record by "store/id". */
export async function readSyncRecords(): Promise<Record<string, unknown>> {
  const db = await getDb();
  const records: Record<string, unknown> = {};
  for (const name of syncStores(db)) {
    for (const record of await db.getAll(name)) {
      const id = name === 'settings' ? (record as { key: string }).key : (record as { id: string }).id;
      records[`${name}/${id}`] = withoutDerived(name, record);
    }
  }
  return records;
}

/** Saves records from another device and removes the ones it deleted, all at once. */
export async function applySyncChanges(put: Record<string, unknown>, remove: string[]) {
  const db = await getDb();
  const names = syncStores(db);
  const tx = db.transaction(names, 'readwrite');
  const split = (key: string) => {
    const at = key.indexOf('/');
    const name = key.slice(0, at) as SyncStoreName;
    return names.includes(name) ? { name, id: key.slice(at + 1) } : undefined;
  };
  for (const [key, record] of Object.entries(put)) {
    const target = split(key);
    if (!target) continue;
    const store = tx.objectStore(target.name);
    if (target.name === 'settings') {
      // Keep this phone's own message settings.
      const own = (await store.get(target.id)) as Record<string, unknown> | undefined;
      const kept = Object.fromEntries((DERIVED.settings ?? []).map((f) => [f, own?.[f]]));
      await store.put({ ...(record as object), ...kept } as never);
    } else {
      await store.put(record as never);
    }
  }
  for (const key of remove) {
    const target = split(key);
    if (target) await tx.objectStore(target.name).delete(target.id);
  }
  await tx.done;
}


export async function loadSyncClock(): Promise<unknown> {
  const db = await getDb();
  return (await db.get('meta', SYNC_CLOCK_KEY))?.clock;
}

export async function saveSyncClock(clock: unknown) {
  const db = await getDb();
  await db.put('meta', { key: SYNC_CLOCK_KEY, clock });
}

/** The next sync starts as if this phone never synced. */
export async function forgetSyncClock() {
  const db = await getDb();
  await db.delete('meta', SYNC_CLOCK_KEY);
}

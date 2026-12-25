import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { v4 as uuidv4 } from 'uuid';
import {
  computeMonthlySpent,
  computeNetWorthChangePercent,
  computeTotalNetWorth,
  computeTotalNetWorthFromAccounts,
  findOverallMonthlyBudget,
  resolveMonthlyBudgetAmount,
  syncAccountBalances,
  syncCategorySpent,
} from '../lib/aggregates';
import { sortBudgets } from '../lib/budgets';
import { findPersonByName, sortPeople } from '../lib/people';
import { reconcileRefundLinks } from '../lib/refunds';
import {
  buildTransactionFromRule,
  computeNextRunAt,
  dayOfMonthAfterEdit,
  findMatchingTransaction,
  processRecurringRules,
} from '../lib/recurring';
import { getMonthStart, setMonthStartDay } from '../lib/month';
import { isSalaryRule, SALARY_ICON } from '../lib/salary';
import { involvesPerson } from '../lib/people';
import { withRollover } from '../lib/rollover';
import {
  clearDatabase,
  deleteReceiptsOf,
  deleteStoredBudget,
  deleteStoredGoal,
  deleteStoredInvestment,
  deleteStoredLoan,
  deleteStoredPerson,
  deleteStoredTransaction,
  deleteRecurringRule,
  loadPersistedData,
  saveAccount,
  saveAllCategories,
  saveBudget,
  saveCategory,
  saveExtractionRules,
  saveGoal,
  saveInvestment,
  saveLoan,
  savePerson,
  sortByCreated,
  saveRecurringRule,
  saveSettings,
  saveSmsDedupeKeys,
  saveTransaction,
  saveTransactions,
} from '../lib/db';
import type {
  Account,
  AppDataState,
  AppSettings,
  Budget,
  Category,
  ExtractionRule,
  Goal,
  Investment,
  Loan,
  NewAccount,
  NewBudget,
  NewCategory,
  NewExtractionRule,
  NewPerson,
  PendingRecurringInstance,
  PendingUpiImport,
  Person,
  RecurringRule,
  Transaction,
  UserSummary,
} from './types';

function buildUserSummary(
  transactions: Transaction[],
  settings: AppSettings,
  accounts: AppDataState['accounts'],
  budgets: Budget[],
): UserSummary {
  const totalNetWorth =
    accounts.length > 0
      ? computeTotalNetWorthFromAccounts(accounts)
      : computeTotalNetWorth(transactions, settings.startingNetWorth);

  const netWorthChangePercent =
    accounts.length > 0
      ? (() => {
          const startOfMonth = getMonthStart(new Date());
          const monthStartTransactions = transactions.filter(
            (transaction) => new Date(transaction.createdAt) < startOfMonth,
          );
          const monthStartAccounts = syncAccountBalances(
            accounts.map((account) => ({
              ...account,
              balance: account.startingBalance,
            })),
            monthStartTransactions,
          );
          const monthStartNetWorth =
            computeTotalNetWorthFromAccounts(monthStartAccounts);

          if (monthStartNetWorth === 0) {
            return totalNetWorth === 0 ? 0 : 100;
          }

          return (
            ((totalNetWorth - monthStartNetWorth) / Math.abs(monthStartNetWorth)) *
            100
          );
        })()
      : computeNetWorthChangePercent(
          transactions,
          settings.startingNetWorth,
        );

  return {
    totalNetWorth,
    monthlySpent: computeMonthlySpent(transactions),
    monthlyBudget: resolveMonthlyBudgetAmount(budgets, settings.monthlyBudget),
    netWorthChangePercent,
  };
}

function withDerivedState(
  transactions: Transaction[],
  categories: Category[],
  accounts: AppDataState['accounts'],
  settings: AppSettings,
  budgets: Budget[],
) {
  setMonthStartDay(settings.monthStartDay);
  const syncedCategories = syncCategorySpent(categories, transactions);
  const syncedAccounts = syncAccountBalances(accounts, transactions);
  const sorted = sortBudgets(budgets);

  return {
    transactions,
    categories: syncedCategories,
    accounts: syncedAccounts,
    budgets: sorted,
    settings,
    user: buildUserSummary(transactions, settings, syncedAccounts, sorted),
  };
}

const initialState: AppDataState = {
  hydrated: false,
  user: {
    totalNetWorth: 0,
    monthlySpent: 0,
    monthlyBudget: 0,
    netWorthChangePercent: 0,
  },
  settings: {
    currency: 'USD',
    theme: 'dark',
    monthlyBudget: 0,
    startingNetWorth: 0,
    netWorthChangePercent: 0,
    smsAutoImport: false,
    smsImportMode: 'confirm',
  },
  transactions: [],
  categories: [],
  accounts: [],
  people: [],
  budgets: [],
  pendingUpiImport: null,
  pendingRecurringQueue: [],
  processedSmsKeys: [],
  extractionRules: [],
  recurringRules: [],
  goals: [],
  loans: [],
  investments: [],
};

async function loadAppState() {
  const data = await loadPersistedData();
  return {
    ...withDerivedState(
      data.transactions,
      data.categories,
      data.accounts,
      data.settings,
      data.budgets ?? [],
    ),
    people: data.people,
    processedSmsKeys: data.processedSmsKeys,
    extractionRules: data.extractionRules,
    recurringRules: data.recurringRules ?? [],
    pendingUpiImport: null as PendingUpiImport | null,
    pendingRecurringQueue: data.pendingRecurring ?? [],
    goals: data.goals,
    loans: data.loans,
    investments: data.investments,
  };
}

function syncRecurringAfterChanges(
  transactions: Transaction[],
  recurringRules: RecurringRule[],
  settings: AppSettings,
  queueAfterResolve: PendingRecurringInstance[],
) {
  const queuedRuleIds = new Set(queueAfterResolve.map((p) => p.ruleId));
  const result = processRecurringRules(
    recurringRules,
    transactions,
    settings,
    new Date(),
    queuedRuleIds,
  );
  // A question is answered once its payment turned up and the rule moved on.
  const nextRuns = new Map(result.recurringRules.map((rule) => [rule.id, rule.nextRunAt]));
  const mergedPending = [
    ...queueAfterResolve.filter((p) => !((nextRuns.get(p.ruleId) ?? '') > p.dueAt)),
    ...result.pending.filter((p) => !queuedRuleIds.has(p.ruleId)),
  ];
  return {
    transactions: result.transactions,
    recurringRules: result.recurringRules,
    pendingRecurringQueue: mergedPending,
    newTransactions: result.newTransactions,
    updatedTransactionIds: result.updatedTransactionIds,
  };
}

function applyRecurringSyncToState(
  base: ReturnType<typeof withDerivedState>,
  sync: ReturnType<typeof syncRecurringAfterChanges>,
) {
  return {
    ...base,
    recurringRules: sync.recurringRules,
    pendingRecurringQueue: sync.pendingRecurringQueue,
  };
}

function sortNewestFirst(transactions: Transaction[]): Transaction[] {
  return [...transactions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export const hydrateApp = createAsyncThunk('app/hydrate', loadAppState);

/** Loads again after another phone's changes were saved. An open question stays open. */
export const reloadFromStorage = createAsyncThunk('app/reloadFromStorage', loadAppState);

/** Re-check due recurring rules (e.g. after resume from background or notification tap). */
export const refreshRecurring = createAsyncThunk(
  'app/refreshRecurring',
  async (_, { getState }) => {
    const state = getState() as { app: AppDataState };
    const sync = syncRecurringAfterChanges(
      state.app.transactions,
      state.app.recurringRules,
      state.app.settings,
      state.app.pendingRecurringQueue,
    );

    for (const t of sync.newTransactions) await saveTransaction(t);
    for (const id of sync.updatedTransactionIds) {
      const row = sync.transactions.find((tx) => tx.id === id);
      if (row) await saveTransaction(row);
    }
    for (const r of sync.recurringRules) await saveRecurringRule(r);

    const nextState = withDerivedState(
      sync.transactions,
      state.app.categories,
      state.app.accounts,
      state.app.settings,
      state.app.budgets,
    );
    await saveAllCategories(nextState.categories);
    return applyRecurringSyncToState(nextState, sync);
  },
);

export const clearAppData = createAsyncThunk('app/clearAppData', async () => {
  await clearDatabase();
  return loadAppState();
});

export const addTransaction = createAsyncThunk(
  'app/addTransaction',
  async (
    /** `createdAt` defaults to now */
    transaction: Omit<Transaction, 'id' | 'createdAt'> & { id?: string; createdAt?: string },
    { getState },
  ) => {
    const state = getState() as { app: AppDataState };
    const id = transaction.id ?? uuidv4();
    const reconciled = reconcileRefundLinks(
      sortNewestFirst([
        { ...transaction, id, createdAt: transaction.createdAt ?? new Date().toISOString() },
        ...state.app.transactions,
      ]),
    );
    const nextTransaction = reconciled.transactions.find((t) => t.id === id)!;

    await saveTransaction(nextTransaction);

    let txs = reconciled.transactions;
    let rules = state.app.recurringRules;
    let queue = state.app.pendingRecurringQueue;

    if (!nextTransaction.recurringRuleId) {
      for (const rule of state.app.recurringRules) {
        if (!rule.active) continue;
        const dueAt = new Date(rule.nextRunAt);
        if (dueAt.getTime() > Date.now()) continue;
        const match = findMatchingTransaction(rule, [nextTransaction], dueAt, state.app.settings);
        if (match) {
          const updated = { ...nextTransaction, recurringRuleId: rule.id };
          await saveTransaction(updated);
          txs = txs.map((t) => (t.id === updated.id ? updated : t));
          const advanced = {
            ...rule,
            nextRunAt: computeNextRunAt(rule, dueAt).toISOString(),
          };
          await saveRecurringRule(advanced);
          rules = rules.map((r) => (r.id === rule.id ? advanced : r));
          queue = queue.filter((p) => p.ruleId !== rule.id);
          break;
        }
      }
    }

    const sync = syncRecurringAfterChanges(txs, rules, state.app.settings, queue);
    for (const t of sync.newTransactions) await saveTransaction(t);
    for (const id of sync.updatedTransactionIds) {
      const row = sync.transactions.find((t) => t.id === id);
      if (row) await saveTransaction(row);
    }
    for (const r of sync.recurringRules) await saveRecurringRule(r);

    const nextState = withDerivedState(
      sync.transactions,
      state.app.categories,
      state.app.accounts,
      state.app.settings,
      state.app.budgets,
    );

    await saveAllCategories(nextState.categories);

    return applyRecurringSyncToState(nextState, sync);
  },
);

export const confirmRecurringPending = createAsyncThunk(
  'app/confirmRecurringPending',
  async (
    payload: { pendingId: string; linkTransactionId?: string },
    { getState },
  ) => {
    const state = getState() as { app: AppDataState };
    const pending = state.app.pendingRecurringQueue.find((p) => p.id === payload.pendingId);
    if (!pending) return state.app;

    const rule = state.app.recurringRules.find((r) => r.id === pending.ruleId);
    if (!rule) return state.app;

    const dueAt = new Date(pending.dueAt);
    let txs = [...state.app.transactions];
    let rules = state.app.recurringRules.map((r) => ({ ...r }));

    if (payload.linkTransactionId) {
      const target = txs.find((t) => t.id === payload.linkTransactionId);
      if (target) {
        const updated = { ...target, recurringRuleId: rule.id };
        await saveTransaction(updated);
        txs = txs.map((t) => (t.id === updated.id ? updated : t));
      }
    } else {
      const created = buildTransactionFromRule(rule, dueAt);
      await saveTransaction(created);
      txs = [created, ...txs.filter((t) => t.id !== created.id)];
    }

    const advanced = {
      ...rule,
      nextRunAt: computeNextRunAt(rule, dueAt).toISOString(),
    };
    await saveRecurringRule(advanced);
    rules = rules.map((r) => (r.id === rule.id ? advanced : r));

    const queue = state.app.pendingRecurringQueue.filter((p) => p.id !== pending.id);
    const sync = syncRecurringAfterChanges(txs, rules, state.app.settings, queue);
    for (const t of sync.newTransactions) await saveTransaction(t);
    for (const id of sync.updatedTransactionIds) {
      const row = sync.transactions.find((t) => t.id === id);
      if (row) await saveTransaction(row);
    }
    for (const r of sync.recurringRules) await saveRecurringRule(r);

    const nextState = withDerivedState(
      sync.transactions,
      state.app.categories,
      state.app.accounts,
      state.app.settings,
      state.app.budgets,
    );
    await saveAllCategories(nextState.categories);
    return applyRecurringSyncToState(nextState, sync);
  },
);

/**
 * A saved payment is a recurring one's due payment, e.g. rent read from a bank message, maybe a
 * few days early: links it, moves the rule to its next date, and drops any question about it.
 */
export const settleRecurringWith = createAsyncThunk(
  'app/settleRecurringWith',
  async (payload: { transactionId: string; ruleId: string; dueAt: string }, { getState }) => {
    const state = getState() as { app: AppDataState };
    const tx = state.app.transactions.find((t) => t.id === payload.transactionId);
    const rule = state.app.recurringRules.find((r) => r.id === payload.ruleId);
    // Already linked, e.g. by addTransaction when the rule was due.
    if (!tx || !rule || tx.recurringRuleId) return state.app;

    const dueAt = new Date(payload.dueAt);
    const linked = isSalaryRule(rule)
      ? { ...tx, recurringRuleId: rule.id, salary: true, icon: SALARY_ICON }
      : { ...tx, recurringRuleId: rule.id };
    await saveTransaction(linked);
    let txs = state.app.transactions.map((t) => (t.id === linked.id ? linked : t));
    let rules = state.app.recurringRules;
    if (new Date(rule.nextRunAt).getTime() <= dueAt.getTime()) {
      const advanced = { ...rule, nextRunAt: computeNextRunAt(rule, dueAt).toISOString() };
      await saveRecurringRule(advanced);
      rules = rules.map((r) => (r.id === rule.id ? advanced : r));
    }
    const queue = state.app.pendingRecurringQueue.filter((p) => p.ruleId !== rule.id);

    const sync = syncRecurringAfterChanges(txs, rules, state.app.settings, queue);
    for (const t of sync.newTransactions) await saveTransaction(t);
    for (const id of sync.updatedTransactionIds) {
      const row = sync.transactions.find((t) => t.id === id);
      if (row) await saveTransaction(row);
    }
    for (const r of sync.recurringRules) await saveRecurringRule(r);
    txs = sync.transactions;

    const nextState = withDerivedState(
      txs,
      state.app.categories,
      state.app.accounts,
      state.app.settings,
      state.app.budgets,
    );
    await saveAllCategories(nextState.categories);
    return applyRecurringSyncToState(nextState, sync);
  },
);

export const skipRecurringPending = createAsyncThunk(
  'app/skipRecurringPending',
  async (pendingId: string, { getState }) => {
    const state = getState() as { app: AppDataState };
    const pending = state.app.pendingRecurringQueue.find((p) => p.id === pendingId);
    if (!pending) return state.app;

    const rule = state.app.recurringRules.find((r) => r.id === pending.ruleId);
    if (!rule) return state.app;

    const dueAt = new Date(pending.dueAt);
    const advanced = {
      ...rule,
      nextRunAt: computeNextRunAt(rule, dueAt).toISOString(),
    };
    await saveRecurringRule(advanced);
    const rules = state.app.recurringRules.map((r) =>
      r.id === rule.id ? advanced : r,
    );

    const queue = state.app.pendingRecurringQueue.filter((p) => p.id !== pendingId);
    const sync = syncRecurringAfterChanges(
      state.app.transactions,
      rules,
      state.app.settings,
      queue,
    );
    for (const t of sync.newTransactions) await saveTransaction(t);
    for (const id of sync.updatedTransactionIds) {
      const row = sync.transactions.find((t) => t.id === id);
      if (row) await saveTransaction(row);
    }
    for (const r of sync.recurringRules) await saveRecurringRule(r);

    const nextState = withDerivedState(
      sync.transactions,
      state.app.categories,
      state.app.accounts,
      state.app.settings,
      state.app.budgets,
    );
    await saveAllCategories(nextState.categories);
    return applyRecurringSyncToState(nextState, sync);
  },
);

export const importTransactionsBulk = createAsyncThunk(
  'app/importTransactionsBulk',
  async (transactions: Transaction[], { getState }) => {
    const state = getState() as { app: AppDataState };
    const existingIds = new Set(state.app.transactions.map((t) => t.id));
    const filtered = transactions.filter((t) => !existingIds.has(t.id));
    if (filtered.length === 0) return state.app;

    const combined = [...filtered, ...state.app.transactions];
    combined.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const { transactions: nextTransactions, changedIds } = reconcileRefundLinks(combined);
    const toSave = new Set([...filtered.map((t) => t.id), ...changedIds]);

    const nextState = withDerivedState(
      nextTransactions,
      state.app.categories,
      state.app.accounts,
      state.app.settings,
      state.app.budgets,
    );

    await saveTransactions(nextTransactions.filter((t) => toSave.has(t.id)));
    await saveAllCategories(nextState.categories);

    return nextState;
  },
);

export type TransactionUpdate = Omit<Transaction, 'createdAt'> & {
  createdAt?: string;
};

export const updateTransaction = createAsyncThunk(
  'app/updateTransaction',
  async (payload: TransactionUpdate, { getState }) => {
    const state = getState() as { app: AppDataState };
    const existing = state.app.transactions.find(
      (transaction) => transaction.id === payload.id,
    );
    if (!existing) {
      throw new Error('Transaction not found');
    }

    const updated: Transaction = {
      ...existing,
      ...payload,
      createdAt: payload.createdAt ?? existing.createdAt,
    };
    if (
      existing.id.startsWith('sms-') &&
      // Turning a payment into a transfer says nothing about its name.
      existing.type !== 'transfer' &&
      updated.type !== 'transfer' &&
      (updated.merchant !== existing.merchant ||
        updated.categoryId !== existing.categoryId ||
        updated.personId !== existing.personId)
    ) {
      updated.correctedAt = new Date().toISOString();
      // Saved by version 0.3, which didn't keep the bank's name separately.
      if (!existing.smsName && existing.merchant !== 'Payment from SMS') {
        updated.smsName = existing.merchant;
      }
    }

    const edited = state.app.transactions.map((transaction) =>
      transaction.id === updated.id ? updated : transaction,
    );
    edited.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    const { transactions: nextTransactions, changedIds } = reconcileRefundLinks(edited);

    const nextState = withDerivedState(
      nextTransactions,
      state.app.categories,
      state.app.accounts,
      state.app.settings,
      state.app.budgets,
    );

    await saveTransactions(
      nextTransactions.filter((t) => t.id === updated.id || changedIds.includes(t.id)),
    );
    await saveAllCategories(nextState.categories);

    return nextState;
  },
);

export const deleteTransaction = createAsyncThunk(
  'app/deleteTransaction',
  async (id: string, { getState }) => {
    const state = getState() as { app: AppDataState };
    const offsetId = state.app.transactions.find((t) => t.id === id)?.offsetId;
    // Debts set off against each other only make sense together.
    const removed = offsetId
      ? state.app.transactions.filter((t) => t.offsetId === offsetId).map((t) => t.id)
      : [id];
    // Refunds of a deleted expense lose that link and count as income again.
    const { transactions: nextTransactions, changedIds } = reconcileRefundLinks(
      state.app.transactions.filter((transaction) => !removed.includes(transaction.id)),
    );
    const nextState = withDerivedState(
      nextTransactions,
      state.app.categories,
      state.app.accounts,
      state.app.settings,
      state.app.budgets,
    );

    for (const removedId of removed) await deleteStoredTransaction(removedId);
    await deleteReceiptsOf(removed);
    await saveTransactions(nextTransactions.filter((t) => changedIds.includes(t.id)));
    await saveAllCategories(nextState.categories);

    return nextState;
  },
);

export const upsertPerson = createAsyncThunk(
  'app/upsertPerson',
  async (payload: NewPerson & { id?: string }, { getState }) => {
    const state = getState() as { app: AppDataState };
    const name = payload.name.trim().replace(/\s+/g, ' ');
    if (!name) throw new Error('Enter a name.');

    const others = state.app.people.filter((p) => p.id !== payload.id);
    for (const candidate of [name, ...(payload.aliases ?? [])]) {
      const clash = findPersonByName(others, candidate);
      if (clash) throw new Error(`“${candidate}” is already used by ${clash.name}.`);
    }

    const person: Person = {
      id: payload.id ?? uuidv4(),
      name,
      aliases: payload.aliases?.length ? payload.aliases : undefined,
    };
    await savePerson(person);
    return { people: sortPeople([...others, person]), personId: person.id };
  },
);

/** Deletes the person only; their transactions stay, without a name. */
export const removePerson = createAsyncThunk(
  'app/removePerson',
  async (id: string, { getState }) => {
    const state = getState() as { app: AppDataState };
    const transactions = state.app.transactions.map((t) =>
      involvesPerson(t, id)
        ? {
            ...t,
            personId: t.personId === id ? undefined : t.personId,
            paidById: t.paidById === id ? undefined : t.paidById,
            shares: t.shares?.filter((share) => share.personId !== id),
          }
        : t,
    );
    await deleteStoredPerson(
      id,
      transactions.filter((_, i) => involvesPerson(state.app.transactions[i]!, id)),
    );
    return { people: state.app.people.filter((p) => p.id !== id), transactions };
  },
);

export const addCategory = createAsyncThunk(
  'app/addCategory',
  async (category: NewCategory, { getState }) => {
    const state = getState() as { app: AppDataState };
    const nextCategory: Category = {
      ...category,
      id: uuidv4(),
      spent: 0,
    };

    const nextCategories = [...state.app.categories, nextCategory];
    const nextState = withDerivedState(
      state.app.transactions,
      nextCategories,
      state.app.accounts,
      state.app.settings,
      state.app.budgets,
    );

    await saveCategory({ ...nextCategory, spent: 0 });
    await saveAllCategories(nextState.categories);

    return { nextState, categoryId: nextCategory.id };
  },
);

export const updateCategory = createAsyncThunk(
  'app/updateCategory',
  async (category: Category, { getState }) => {
    const state = getState() as { app: AppDataState };
    const existing = state.app.categories.find((c) => c.id === category.id);
    if (!existing) throw new Error('Category not found');

    const updated: Category = {
      ...existing,
      ...category,
      spent: existing.spent,
      budgetEnabled: category.budgetEnabled ?? existing.budgetEnabled,
      rolloverEnabled: category.rolloverEnabled ?? existing.rolloverEnabled,
      budget: category.budgetEnabled ? category.budget : 0,
    };

    const nextCategories = state.app.categories.map((c) => (c.id === updated.id ? updated : c));
    const nextState = withDerivedState(
      state.app.transactions,
      nextCategories,
      state.app.accounts,
      state.app.settings,
      state.app.budgets,
    );

    await saveCategory(updated);
    await saveAllCategories(nextState.categories);
    return nextState;
  },
);

export const addAccount = createAsyncThunk(
  'app/addAccount',
  async (account: NewAccount, { getState }) => {
    const state = getState() as { app: AppDataState };
    const nextAccount = {
      ...account,
      id: uuidv4(),
      balance: account.startingBalance,
    };

    const nextAccounts = [...state.app.accounts, nextAccount];
    const nextState = withDerivedState(
      state.app.transactions,
      state.app.categories,
      nextAccounts,
      state.app.settings,
      state.app.budgets,
    );

    await saveAccount(nextAccount);

    return { nextState, accountId: nextAccount.id };
  },
);

export const updateAccount = createAsyncThunk(
  'app/updateAccount',
  async (account: Account, { getState }) => {
    const state = getState() as { app: AppDataState };
    const nextState = withDerivedState(
      state.app.transactions,
      state.app.categories,
      state.app.accounts.map((a) => (a.id === account.id ? account : a)),
      state.app.settings,
      state.app.budgets,
    );

    await saveAccount(nextState.accounts.find((a) => a.id === account.id)!);

    return nextState;
  },
);

export const updateBudget = createAsyncThunk(
  'app/updateBudget',
  async (amount: number, { getState }) => {
    const state = getState() as { app: AppDataState };
    const nextSettings = { ...state.app.settings, monthlyBudget: amount };

    let nextBudgets = state.app.budgets;
    const overall = findOverallMonthlyBudget(state.app.budgets);
    if (overall) {
      const updated = withRollover({ ...overall, amount }, overall, state.app.transactions);
      await saveBudget(updated);
      nextBudgets = state.app.budgets.map((b) => (b.id === updated.id ? updated : b));
    }

    const nextState = withDerivedState(
      state.app.transactions,
      state.app.categories,
      state.app.accounts,
      nextSettings,
      nextBudgets,
    );

    await saveSettings(nextSettings);

    return nextState;
  },
);

export type BudgetUpsert = NewBudget & { id?: string };

export const upsertBudget = createAsyncThunk(
  'app/upsertBudget',
  async (payload: BudgetUpsert, { getState }) => {
    const state = getState() as { app: AppDataState };
    const existing = payload.id
      ? state.app.budgets.find((b) => b.id === payload.id)
      : undefined;

    const categoryIds = payload.categoryIds?.filter(Boolean) ?? [];
    const accountIds = payload.accountIds?.filter(Boolean) ?? [];
    const includeTypes =
      payload.includeTypes?.length ? payload.includeTypes : (['expense'] as const);

    const draft: Budget = {
      id: existing?.id ?? uuidv4(),
      name: payload.name.trim(),
      amount: Math.abs(payload.amount),
      period: payload.period,
      customDays:
        payload.period === 'custom'
          ? Math.max(1, Math.floor(payload.customDays ?? 30))
          : undefined,
      anchorDate: payload.anchorDate,
      categoryIds: categoryIds.length ? categoryIds : undefined,
      accountIds: accountIds.length ? accountIds : undefined,
      includeTypes: [...includeTypes],
      rolloverEnabled: payload.rolloverEnabled ?? false,
      icon: payload.icon || 'account_balance_wallet',
      color: payload.color || 'primary',
      active: payload.active,
      sortOrder: payload.sortOrder ?? existing?.sortOrder ?? state.app.budgets.length,
    };

    const nextBudget = withRollover(draft, existing, state.app.transactions);
    await saveBudget(nextBudget);

    const nextBudgets = existing
      ? state.app.budgets.map((b) => (b.id === nextBudget.id ? nextBudget : b))
      : [...state.app.budgets, nextBudget];

    let nextSettings = state.app.settings;
    const isOverallMonthly =
      nextBudget.active &&
      nextBudget.period === 'monthly' &&
      (!nextBudget.categoryIds || nextBudget.categoryIds.length === 0) &&
      (!nextBudget.accountIds || nextBudget.accountIds.length === 0);

    if (isOverallMonthly) {
      nextSettings = { ...nextSettings, monthlyBudget: nextBudget.amount };
      await saveSettings(nextSettings);
    }

    return withDerivedState(
      state.app.transactions,
      state.app.categories,
      state.app.accounts,
      nextSettings,
      nextBudgets,
    );
  },
);

export const removeBudget = createAsyncThunk(
  'app/removeBudget',
  async (id: string, { getState }) => {
    const state = getState() as { app: AppDataState };
    await deleteStoredBudget(id);
    const nextBudgets = state.app.budgets.filter((b) => b.id !== id);
    return withDerivedState(
      state.app.transactions,
      state.app.categories,
      state.app.accounts,
      state.app.settings,
      nextBudgets,
    );
  },
);

export const updateSettings = createAsyncThunk(
  'app/updateSettings',
  async (partial: Partial<AppSettings>, { getState }) => {
    const state = getState() as { app: AppDataState };
    const nextSettings = { ...state.app.settings, ...partial };
    const nextState = withDerivedState(
      state.app.transactions,
      state.app.categories,
      state.app.accounts,
      nextSettings,
      state.app.budgets,
    );

    await saveSettings(nextSettings);

    return nextState;
  },
);

export const setPendingUpiImport = createAsyncThunk(
  'app/setPendingUpiImport',
  async (pending: PendingUpiImport | null) => pending,
);

export const upsertExtractionRule = createAsyncThunk(
  'app/upsertExtractionRule',
  async (rule: NewExtractionRule & { id?: string }, { getState }) => {
    const state = getState() as { app: AppDataState };
    const existing = rule.id
      ? state.app.extractionRules.find((item) => item.id === rule.id)
      : undefined;

    const nextRule: ExtractionRule = {
      id: existing?.id ?? uuidv4(),
      name: rule.name.trim(),
      enabled: rule.enabled,
      priority:
        rule.priority ??
        existing?.priority ??
        (state.app.extractionRules.length > 0
          ? Math.max(...state.app.extractionRules.map((item) => item.priority)) + 1
          : 1),
      senderPattern: rule.senderPattern?.trim() || undefined,
      bodyPattern: rule.bodyPattern?.trim() || undefined,
      merchantPattern: rule.merchantPattern?.trim() || undefined,
      transactionType: rule.transactionType,
      categoryId: rule.categoryId || undefined,
      accountId: rule.accountId || undefined,
      noteTemplate: rule.noteTemplate?.trim() || undefined,
      promptCategory: rule.promptCategory,
      promptAccount: rule.promptAccount,
      promptNote: rule.promptNote,
    };

    const nextRules = existing
      ? state.app.extractionRules.map((item) =>
          item.id === nextRule.id ? nextRule : item,
        )
      : [...state.app.extractionRules, nextRule];

    nextRules.sort((a, b) => a.priority - b.priority);
    await saveExtractionRules(nextRules);
    return nextRules;
  },
);

export const deleteExtractionRule = createAsyncThunk(
  'app/deleteExtractionRule',
  async (id: string, { getState }) => {
    const state = getState() as { app: AppDataState };
    const nextRules = state.app.extractionRules.filter((rule) => rule.id !== id);
    await saveExtractionRules(nextRules);
    return nextRules;
  },
);

export const reorderExtractionRules = createAsyncThunk(
  'app/reorderExtractionRules',
  async (orderedIds: string[], { getState }) => {
    const state = getState() as { app: AppDataState };
    const byId = new Map(state.app.extractionRules.map((rule) => [rule.id, rule]));
    const nextRules = orderedIds
      .map((id, index) => {
        const rule = byId.get(id);
        return rule ? { ...rule, priority: index + 1 } : null;
      })
      .filter((rule): rule is ExtractionRule => rule != null);

    await saveExtractionRules(nextRules);
    return nextRules;
  },
);

export const markSmsProcessed = createAsyncThunk(
  'app/markSmsProcessed',
  async (dedupeKey: string, { getState }) => {
    const state = getState() as { app: AppDataState };
    if (state.app.processedSmsKeys.includes(dedupeKey)) {
      return state.app.processedSmsKeys;
    }
    const next = [...state.app.processedSmsKeys, dedupeKey];
    await saveSmsDedupeKeys(next);
    return next;
  },
);

export type RecurringRuleUpsert = Omit<RecurringRule, 'id' | 'nextRunAt'> & {
  id?: string;
  nextRunAt?: string;
};

export const upsertRecurringRule = createAsyncThunk(
  'app/upsertRecurringRule',
  async (payload: RecurringRuleUpsert, { getState }) => {
    const state = getState() as { app: AppDataState };
    const existing = payload.id
      ? state.app.recurringRules.find((r) => r.id === payload.id)
      : undefined;

    const interval = Math.max(1, Math.floor(payload.interval));
    const now = new Date();
    const nextRule: RecurringRule = {
      id: existing?.id ?? uuidv4(),
      name: payload.name.trim(),
      amount: Math.abs(payload.amount),
      type: payload.type,
      categoryId: payload.type === 'expense' ? payload.categoryId : undefined,
      accountId: payload.type === 'transfer' ? undefined : payload.accountId,
      fromAccountId: payload.type === 'transfer' ? payload.fromAccountId : undefined,
      toAccountId: payload.type === 'transfer' ? payload.toAccountId : undefined,
      cadence: payload.cadence,
      interval,
      startDate: payload.startDate,
      nextRunAt: payload.nextRunAt ?? existing?.nextRunAt ?? now.toISOString(),
      endDate: payload.endDate || undefined,
      active: payload.active,
    };
    nextRule.dayOfMonth = dayOfMonthAfterEdit(nextRule, existing);

    await saveRecurringRule(nextRule);
    const nextRules = existing
      ? state.app.recurringRules.map((r) => (r.id === nextRule.id ? nextRule : r))
      : [...state.app.recurringRules, nextRule];

    nextRules.sort((a, b) => new Date(a.nextRunAt).getTime() - new Date(b.nextRunAt).getTime());
    return nextRules;
  },
);

export const removeRecurringRule = createAsyncThunk(
  'app/removeRecurringRule',
  async (id: string, { getState }) => {
    const state = getState() as { app: AppDataState };
    await deleteRecurringRule(id);
    return state.app.recurringRules.filter((r) => r.id !== id);
  },
);

export type GoalUpsert = Omit<Goal, 'id' | 'createdAt'> & { id?: string };

export const upsertGoal = createAsyncThunk(
  'app/upsertGoal',
  async (payload: GoalUpsert, { getState }) => {
    const state = getState() as { app: AppDataState };
    const existing = state.app.goals.find((g) => g.id === payload.id);
    const goal: Goal = {
      ...payload,
      id: existing?.id ?? uuidv4(),
      name: payload.name.trim(),
      target: Math.abs(payload.target),
      targetDate: payload.targetDate || undefined,
      accountId: payload.accountId || undefined,
      contributions: payload.contributions?.length ? payload.contributions : undefined,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    await saveGoal(goal);
    return sortByCreated([...state.app.goals.filter((g) => g.id !== goal.id), goal]);
  },
);

export const removeGoal = createAsyncThunk(
  'app/removeGoal',
  async (id: string, { getState }) => {
    const state = getState() as { app: AppDataState };
    await deleteStoredGoal(id);
    return state.app.goals.filter((g) => g.id !== id);
  },
);

export type LoanUpsert = Omit<Loan, 'id' | 'createdAt'> & { id?: string };

export const upsertLoan = createAsyncThunk(
  'app/upsertLoan',
  async (payload: LoanUpsert, { getState }) => {
    const state = getState() as { app: AppDataState };
    const existing = state.app.loans.find((l) => l.id === payload.id);
    const loan: Loan = {
      ...payload,
      id: existing?.id ?? uuidv4(),
      name: payload.name.trim(),
      lender: payload.lender?.trim() || undefined,
      principal: Math.abs(payload.principal),
      annualRate: Math.max(0, payload.annualRate),
      tenureMonths: Math.max(1, Math.round(payload.tenureMonths)),
      emi: payload.emi && payload.emi > 0 ? payload.emi : undefined,
      recurringRuleId: payload.recurringRuleId || undefined,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    await saveLoan(loan);
    return sortByCreated([...state.app.loans.filter((l) => l.id !== loan.id), loan]);
  },
);

/** Its recurring payment stays; the payments already made are real spending. */
export const removeLoan = createAsyncThunk(
  'app/removeLoan',
  async (id: string, { getState }) => {
    const state = getState() as { app: AppDataState };
    await deleteStoredLoan(id);
    return state.app.loans.filter((l) => l.id !== id);
  },
);

export type InvestmentUpsert = Omit<Investment, 'id' | 'createdAt'> & { id?: string };

export const upsertInvestment = createAsyncThunk(
  'app/upsertInvestment',
  async (payload: InvestmentUpsert, { getState }) => {
    const state = getState() as { app: AppDataState };
    const existing = state.app.investments.find((i) => i.id === payload.id);
    const investment: Investment = {
      ...payload,
      id: existing?.id ?? uuidv4(),
      name: payload.name.trim(),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    await saveInvestment(investment);
    return sortByCreated([...state.app.investments.filter((i) => i.id !== investment.id), investment]);
  },
);

/** Several at once, e.g. after new NAVs arrived. */
export const saveInvestments = createAsyncThunk(
  'app/saveInvestments',
  async (changed: Investment[], { getState }) => {
    const state = getState() as { app: AppDataState };
    for (const investment of changed) await saveInvestment(investment);
    const byId = new Map(changed.map((i) => [i.id, i]));
    return state.app.investments.map((i) => byId.get(i.id) ?? i);
  },
);

/** Its monthly transfer is turned off by the page; recorded instalments stay. */
export const removeInvestment = createAsyncThunk(
  'app/removeInvestment',
  async (id: string, { getState }) => {
    const state = getState() as { app: AppDataState };
    await deleteStoredInvestment(id);
    return state.app.investments.filter((i) => i.id !== id);
  },
);

const appSlice = createSlice({
  name: 'app',
  initialState,
  reducers: {
    clearPendingUpiImport(state) {
      state.pendingUpiImport = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(hydrateApp.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
        hydrated: true,
      }))
      .addCase(reloadFromStorage.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
        pendingUpiImport: state.pendingUpiImport,
      }))
      .addCase(setPendingUpiImport.fulfilled, (state, action) => {
        state.pendingUpiImport = action.payload;
      })
      .addCase(markSmsProcessed.fulfilled, (state, action) => {
        state.processedSmsKeys = action.payload;
      })
      .addCase(addTransaction.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(importTransactionsBulk.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(updateTransaction.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(deleteTransaction.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(upsertPerson.fulfilled, (state, action) => {
        state.people = action.payload.people;
      })
      .addCase(removePerson.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(addCategory.fulfilled, (state, action) => ({
        ...state,
        ...action.payload.nextState,
      }))
      .addCase(updateCategory.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(addAccount.fulfilled, (state, action) => ({
        ...state,
        ...action.payload.nextState,
      }))
      .addCase(updateAccount.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(updateBudget.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(upsertBudget.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(removeBudget.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(updateSettings.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(clearAppData.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
        hydrated: true,
      }))
      .addCase(upsertExtractionRule.fulfilled, (state, action) => {
        state.extractionRules = action.payload;
      })
      .addCase(deleteExtractionRule.fulfilled, (state, action) => {
        state.extractionRules = action.payload;
      })
      .addCase(reorderExtractionRules.fulfilled, (state, action) => {
        state.extractionRules = action.payload;
      })
      .addCase(upsertRecurringRule.fulfilled, (state, action) => {
        state.recurringRules = action.payload;
      })
      .addCase(removeRecurringRule.fulfilled, (state, action) => {
        state.recurringRules = action.payload;
      })
      .addCase(confirmRecurringPending.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(settleRecurringWith.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(skipRecurringPending.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(refreshRecurring.fulfilled, (state, action) => ({
        ...state,
        ...action.payload,
      }))
      .addCase(upsertGoal.fulfilled, (state, action) => {
        state.goals = action.payload;
      })
      .addCase(removeGoal.fulfilled, (state, action) => {
        state.goals = action.payload;
      })
      .addCase(upsertLoan.fulfilled, (state, action) => {
        state.loans = action.payload;
      })
      .addCase(removeLoan.fulfilled, (state, action) => {
        state.loans = action.payload;
      })
      .addCase(upsertInvestment.fulfilled, (state, action) => {
        state.investments = action.payload;
      })
      .addCase(saveInvestments.fulfilled, (state, action) => {
        state.investments = action.payload;
      })
      .addCase(removeInvestment.fulfilled, (state, action) => {
        state.investments = action.payload;
      });
  },
});

export const { clearPendingUpiImport } = appSlice.actions;
export default appSlice.reducer;

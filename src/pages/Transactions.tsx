import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { useSearchParams } from 'react-router-dom';
import { useAppSelector } from '../store/hooks';
import { useTransactionRow } from '../hooks/useTransactionRow';
import { formatCurrency } from '../lib/format';
import { PAYMENT_METHODS, parsePaymentMethod } from '../lib/payment';
import { getLinkedRefundTotal, getNetExpense, getRefundedByExpense } from '../lib/refunds';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import TransactionRow from '../components/TransactionRow';
import Card from '../components/ui/Card';
import BottomSheet from '../components/BottomSheet';
import Button from '../components/ui/Button';
import type { Transaction } from '../store/types';
import {
  applyTransactionFilters,
  defaultTransactionFilters,
  getDefaultCustomStartEnd,
  parseTransactionFiltersFromSearchParams,
  sanitizeTransactionFilters,
  writeTransactionFiltersToSearchParams,
  type TransactionFilters,
} from '../lib/transactionFilters';

const PAGE_SIZE = 100;

const TYPES = [
  { value: 'all', label: 'All' },
  { value: 'expense', label: 'Spent' },
  { value: 'income', label: 'Received' },
  { value: 'transfer', label: 'Moved' },
] as const;

/** Filters set in the sheet, not counting search and type, which show on the page. */
function countSheetFilters(f: TransactionFilters): number {
  return [
    f.preset !== 'all',
    f.categoryId,
    f.accountId,
    f.fromAccountId,
    f.toAccountId,
    f.personId,
    f.paymentMethod,
    f.amountMin != null,
    f.amountMax != null,
    f.recurring && f.recurring !== 'all',
  ].filter(Boolean).length;
}

type Day = { key: string; date: Date; items: Transaction[] };
type Month = { key: string; date: Date; days: Day[] };

/** Expects newest first. */
function groupByMonthAndDay(transactions: Transaction[]): Month[] {
  const months: Month[] = [];
  for (const tx of transactions) {
    const date = new Date(tx.createdAt);
    const monthKey = `${date.getFullYear()}-${date.getMonth()}`;
    const dayKey = `${monthKey}-${date.getDate()}`;
    let month = months.at(-1);
    if (month?.key !== monthKey) {
      month = { key: monthKey, date, days: [] };
      months.push(month);
    }
    let day = month!.days.at(-1);
    if (day?.key !== dayKey) {
      day = { key: dayKey, date, items: [] };
      month!.days.push(day);
    }
    day!.items.push(tx);
  }
  return months;
}

export default function Transactions() {
  const { transactions, settings, categories, accounts, people } = useAppSelector(
    (state) => state.app,
  );
  const rowProps = useTransactionRow();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeFilters = useMemo(
    () => sanitizeTransactionFilters(parseTransactionFiltersFromSearchParams(searchParams)),
    [searchParams],
  );
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<TransactionFilters>(activeFilters);
  const [query, setQuery] = useState(activeFilters.q ?? '');
  const [limit, setLimit] = useState(PAGE_SIZE);

  const filtered = useMemo(
    () => applyTransactionFilters(transactions, activeFilters, { people, categories, accounts }),
    [transactions, activeFilters, people, categories, accounts],
  );
  const tagSpent = useMemo(() => {
    if (!activeFilters.tag) return 0;
    const refunded = getRefundedByExpense(transactions);
    return filtered.reduce(
      (total, tx) => total + (tx.type === 'expense' ? getNetExpense(tx, refunded) : 0),
      0,
    );
  }, [activeFilters.tag, filtered, transactions]);
  const months = useMemo(() => groupByMonthAndDay(filtered.slice(0, limit)), [filtered, limit]);
  // Totals cover the whole month, even when some of its rows are not loaded yet.
  const monthTotals = useMemo(() => {
    const refunded = getRefundedByExpense(transactions);
    const totals = new Map<string, { spent: number; received: number }>();
    for (const tx of filtered) {
      const date = new Date(tx.createdAt);
      const key = `${date.getFullYear()}-${date.getMonth()}`;
      const total = totals.get(key) ?? { spent: 0, received: 0 };
      if (tx.type === 'expense') total.spent += getNetExpense(tx, refunded);
      if (tx.type === 'income') total.received += tx.amount - getLinkedRefundTotal(tx);
      totals.set(key, total);
    }
    return totals;
  }, [filtered, transactions]);

  const sheetFilters = countSheetFilters(activeFilters);
  const today = new Date();
  const money = (value: number) =>
    formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });

  const applyFilters = (
    change: (current: TransactionFilters) => TransactionFilters,
  ) => {
    setLimit(PAGE_SIZE);
    // The address updates at once but this page re-renders later, so quick changes in a row
    // must build on the address or they would bring back the previous filters.
    const params = new URLSearchParams(window.location.search);
    const current = parseTransactionFiltersFromSearchParams(params);
    setSearchParams(
      writeTransactionFiltersToSearchParams(
        params,
        sanitizeTransactionFilters(change(current)),
      ),
      { replace: true },
    );
  };
  const clearAll = () => {
    setQuery('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Activity" />

      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1">
            <span aria-hidden="true" className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[20px] text-muted">
              search
            </span>
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                const q = event.target.value;
                applyFilters((current) => ({ ...current, q }));
              }}
              placeholder="Search names, notes, #tags, amounts"
              aria-label="Search transactions"
              className="input-field !bg-surface !pl-11"
            />
          </label>
          <Button
            variant="secondary"
            className={clsx('!h-auto shrink-0', sheetFilters === 0 && '!bg-surface')}
            onClick={() => {
              setDraftFilters(activeFilters);
              setFilterSheetOpen(true);
            }}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">tune</span>
            {sheetFilters > 0 ? `Filters (${sheetFilters})` : 'Filters'}
          </Button>
        </div>
        <div className="flex gap-2" role="group" aria-label="Type">
          {TYPES.map(({ value, label }) => {
            const active = (activeFilters.type ?? 'all') === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  applyFilters((current) => ({
                    ...current,
                    type: value,
                    // These only apply to one type.
                    categoryId: value === 'expense' ? current.categoryId : undefined,
                    fromAccountId: undefined,
                    toAccountId: undefined,
                  }))
                }
                className={clsx(
                  'h-10 rounded-xl px-3.5 text-[15px] transition-colors',
                  active
                    ? 'bg-brand text-brand-fg font-semibold'
                    : 'text-muted font-medium hover:bg-surface',
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
        {activeFilters.tag ? (
          <div className="flex items-center gap-3 rounded-xl bg-brand-muted px-3 py-2">
            <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-brand">sell</span>
            <p className="min-w-0 flex-1 text-[15px] text-fg">
              <span className="font-semibold">#{activeFilters.tag}</span>
              <span className="text-muted">
                {' '}
                · {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'}
                {tagSpent > 0 ? `, ${money(tagSpent)} spent` : ''}
              </span>
            </p>
            <button
              type="button"
              aria-label={`Stop showing only #${activeFilters.tag}`}
              onClick={() => applyFilters((current) => ({ ...current, tag: undefined }))}
              className="-my-1 -mr-1 flex h-10 w-10 items-center justify-center rounded-full text-muted"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={transactions.length === 0 ? 'receipt_long' : 'search_off'}
            title={transactions.length === 0 ? 'Nothing here yet' : 'Nothing matches'}
            description={
              transactions.length === 0
                ? 'Add what you spent today to get started.'
                : 'Try a different search or clear the filters.'
            }
            action={
              transactions.length === 0 ? { label: 'Add transaction', to: '/add' } : undefined
            }
          />
          {transactions.length > 0 ? (
            <div className="flex justify-center pb-4">
              <Button variant="secondary" onClick={clearAll}>
                Clear search and filters
              </Button>
            </div>
          ) : null}
        </Card>
      ) : (
        months.map((month) => {
          const total = monthTotals.get(month.key)!;
          return (
            <section key={month.key}>
              <div className="flex items-baseline justify-between gap-3 px-1 mb-2">
                <h2 className="text-h2 font-semibold text-fg">
                  {month.date.toLocaleDateString('en-US', {
                    month: 'long',
                    year:
                      month.date.getFullYear() === today.getFullYear() ? undefined : 'numeric',
                  })}
                </h2>
                <p className="text-[15px] tabular-nums text-muted">
                  {total.received > 0 ? (
                    <span className="text-success">+{money(total.received)}</span>
                  ) : null}
                  {total.spent > 0 ? <span className="ml-3">{money(total.spent)} spent</span> : null}
                </p>
              </div>
              <Card padding="none" className="divide-y divide-border">
                {month.days.map((day) => {
                  const isToday = day.date.toDateString() === today.toDateString();
                  return (
                    <div key={day.key} className="flex gap-1 py-2 pl-3 pr-2">
                      <h3
                        className="w-11 shrink-0 pt-2.5 text-center"
                        aria-label={day.date.toLocaleDateString('en-GB', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                        })}
                      >
                        <span
                          className={clsx(
                            'mx-auto flex h-8 w-8 items-center justify-center rounded-full text-[18px] font-semibold tabular-nums leading-none',
                            isToday ? 'bg-today text-[#10231c]' : 'text-fg',
                          )}
                        >
                          {day.date.getDate()}
                        </span>
                        <span className="block text-muted text-[14px] font-normal">
                          {day.date.toLocaleDateString('en-US', { weekday: 'short' })}
                        </span>
                      </h3>
                      <div className="min-w-0 flex-1">
                        {day.items.map((tx) => (
                          <TransactionRow key={tx.id} {...rowProps(tx)} showDate={false} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </Card>
            </section>
          );
        })
      )}

      {filtered.length > limit ? (
        <Button variant="secondary" fullWidth onClick={() => setLimit((n) => n + PAGE_SIZE)}>
          Show older transactions
        </Button>
      ) : null}

      <BottomSheet
        open={filterSheetOpen}
        title="Filters"
        onClose={() => setFilterSheetOpen(false)}
        maxWidthClassName="max-w-lg"
      >
        <div className="px-5 pb-5 flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-2">
              <span className="text-fg text-[14px] font-medium">Date</span>
              <select
                className="input-field"
                value={draftFilters.preset}
                onChange={(e) => {
                  const preset = e.target.value as TransactionFilters['preset'];
                  setDraftFilters((prev) => {
                    if (preset === 'custom') {
                      const { start, end } = getDefaultCustomStartEnd();
                      return { ...prev, preset, start: prev.start ?? start, end: prev.end ?? end };
                    }
                    return { ...prev, preset, start: undefined, end: undefined };
                  });
                }}
              >
                <option value="all">All time</option>
                <option value="today">Today</option>
                <option value="week">Last 7 days</option>
                <option value="month">This month</option>
                <option value="last30">Last 30 days</option>
                <option value="custom">Custom</option>
              </select>
            </label>

            <label className="flex flex-col gap-2">
              <span className="text-fg text-[14px] font-medium">Type</span>
              <select
                className="input-field"
                value={draftFilters.type ?? 'all'}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    type:
                      e.target.value === 'expense' ||
                      e.target.value === 'income' ||
                      e.target.value === 'transfer'
                        ? e.target.value
                        : 'all',
                    categoryId: e.target.value === 'transfer' ? undefined : prev.categoryId,
                    fromAccountId: e.target.value === 'transfer' ? prev.fromAccountId : undefined,
                    toAccountId: e.target.value === 'transfer' ? prev.toAccountId : undefined,
                  }))
                }
              >
                <option value="all">All</option>
                <option value="expense">Expense</option>
                <option value="income">Income</option>
                <option value="transfer">Transfer</option>
              </select>
            </label>
          </div>

          {draftFilters.preset === 'custom' ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-2">
                <span className="text-fg text-[14px] font-medium">From</span>
                <input
                  type="date"
                  className="input-field"
                  value={draftFilters.start ?? ''}
                  onChange={(e) => setDraftFilters((prev) => ({ ...prev, start: e.target.value }))}
                />
              </label>
              <label className="flex flex-col gap-2">
                <span className="text-fg text-[14px] font-medium">To</span>
                <input
                  type="date"
                  className="input-field"
                  value={draftFilters.end ?? ''}
                  onChange={(e) => setDraftFilters((prev) => ({ ...prev, end: e.target.value }))}
                />
              </label>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-2">
              <span className="text-fg text-[14px] font-medium">Min amount</span>
              <input
                type="number"
                min="0"
                step="0.01"
                className="input-field"
                value={draftFilters.amountMin ?? ''}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    amountMin: e.target.value === '' ? undefined : Number.parseFloat(e.target.value),
                  }))
                }
              />
            </label>
            <label className="flex flex-col gap-2">
              <span className="text-fg text-[14px] font-medium">Max amount</span>
              <input
                type="number"
                min="0"
                step="0.01"
                className="input-field"
                value={draftFilters.amountMax ?? ''}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    amountMax: e.target.value === '' ? undefined : Number.parseFloat(e.target.value),
                  }))
                }
              />
            </label>
          </div>

          {draftFilters.type !== 'transfer' ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-2">
                <span className="text-fg text-[14px] font-medium">Account</span>
                <select
                  className="input-field"
                  value={draftFilters.accountId ?? ''}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      accountId: e.target.value || undefined,
                    }))
                  }
                >
                  <option value="">Any</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-2">
                <span className="text-fg text-[14px] font-medium">Category</span>
                <select
                  className="input-field"
                  value={draftFilters.categoryId ?? ''}
                  disabled={draftFilters.type !== 'expense'}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      categoryId: e.target.value || undefined,
                    }))
                  }
                >
                  <option value="">Any</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {draftFilters.type !== 'expense' ? (
                  <span className="text-subtle text-[13px]">Category applies to expenses only.</span>
                ) : null}
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-2">
                <span className="text-fg text-[14px] font-medium">From account</span>
                <select
                  className="input-field"
                  value={draftFilters.fromAccountId ?? ''}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      fromAccountId: e.target.value || undefined,
                    }))
                  }
                >
                  <option value="">Any</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-2">
                <span className="text-fg text-[14px] font-medium">To account</span>
                <select
                  className="input-field"
                  value={draftFilters.toAccountId ?? ''}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      toAccountId: e.target.value || undefined,
                    }))
                  }
                >
                  <option value="">Any</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-2 col-span-2">
                <span className="text-fg text-[14px] font-medium">Any account</span>
                <select
                  className="input-field"
                  value={draftFilters.accountId ?? ''}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      accountId: e.target.value || undefined,
                    }))
                  }
                >
                  <option value="">Any</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <span className="text-subtle text-[13px]">
                  Matches either “from” or “to”. Use the fields above to match specifically.
                </span>
              </label>
            </div>
          )}

          {draftFilters.type !== 'transfer' ? (
            <label className="flex flex-col gap-2">
              <span className="text-fg text-[14px] font-medium">Payment method</span>
              <select
                className="input-field"
                value={draftFilters.paymentMethod ?? ''}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    paymentMethod: parsePaymentMethod(e.target.value),
                  }))
                }
              >
                <option value="">Any</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {draftFilters.type !== 'transfer' && people.length > 0 ? (
            <label className="flex flex-col gap-2">
              <span className="text-fg text-[14px] font-medium">Person</span>
              <select
                className="input-field"
                value={draftFilters.personId ?? ''}
                onChange={(e) =>
                  setDraftFilters((prev) => ({ ...prev, personId: e.target.value || undefined }))
                }
              >
                <option value="">Any</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              fullWidth
              onClick={() => {
                setDraftFilters({ ...defaultTransactionFilters(), q: activeFilters.q });
              }}
            >
              Clear
            </Button>
            <Button
              type="button"
              fullWidth
              onClick={() => {
                applyFilters(() => draftFilters);
                setFilterSheetOpen(false);
              }}
            >
              Apply
            </Button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}

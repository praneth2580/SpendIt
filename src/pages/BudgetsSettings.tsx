import { useMemo, useState } from 'react';
import clsx from 'clsx';
import BottomSheet from '../components/BottomSheet';
import Button from '../components/ui/Button';
import BudgetBar from '../components/BudgetBar';
import PageHeader from '../components/PageHeader';
import Card from '../components/ui/Card';
import PickerTile, { PickerRail } from '../components/PickerTile';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import {
  computeBudgetSpent,
  getBudgetWindow,
} from '../lib/aggregates';
import { formatCurrency, getCurrencySymbol } from '../lib/format';
import { categoryStyles } from '../lib/styles';
import { BUDGET_ICON_OPTIONS, COLOR_OPTIONS } from '../lib/seed';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { LAST_START_DAY } from '../lib/month';
import { removeBudget, updateSettings, upsertBudget } from '../store/appSlice';
import { getBudgetLimit } from '../lib/rollover';
import type { Budget, BudgetPeriod } from '../store/types';

const PERIOD_OPTIONS: Array<{ value: BudgetPeriod; label: string }> = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Biweekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
  { value: 'custom', label: 'Custom days' },
];

function todayYmd(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function formatWindowLabel(budget: Budget): string {
  const { start, end } = getBudgetWindow(budget);
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  const endInclusive = new Date(end.getTime() - 1);
  return `${start.toLocaleDateString(undefined, opts)} – ${endInclusive.toLocaleDateString(undefined, opts)}`;
}

type BudgetDraft = {
  id?: string;
  name: string;
  amount: string;
  period: BudgetPeriod;
  customDays: string;
  anchorDate: string;
  categoryIds: string[];
  accountIds: string[];
  includeTransfer: boolean;
  rolloverEnabled: boolean;
  icon: string;
  color: 'primary' | 'secondary' | 'tertiary';
  active: boolean;
};

function toDraft(budget: Budget | null): BudgetDraft {
  if (!budget) {
    return {
      name: '',
      amount: '',
      period: 'monthly',
      customDays: '30',
      anchorDate: todayYmd(),
      categoryIds: [],
      accountIds: [],
      includeTransfer: false,
      rolloverEnabled: false,
      icon: 'account_balance_wallet',
      color: 'primary',
      active: true,
    };
  }
  return {
    id: budget.id,
    name: budget.name,
    amount: String(budget.amount),
    period: budget.period,
    customDays: String(budget.customDays ?? 30),
    anchorDate: budget.anchorDate,
    categoryIds: budget.categoryIds ?? [],
    accountIds: budget.accountIds ?? [],
    includeTransfer: (budget.includeTypes ?? ['expense']).includes('transfer'),
    rolloverEnabled: budget.rolloverEnabled ?? false,
    icon: budget.icon,
    color: budget.color,
    active: budget.active,
  };
}

function toggleId(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 cursor-pointer px-4 py-3.5">
      <span className="min-w-0">
        <span className="block text-fg text-[14px] font-medium">{label}</span>
        {description ? (
          <span className="block text-subtle text-[13px] mt-0.5 leading-snug">{description}</span>
        ) : null}
      </span>
      <input
        type="checkbox"
        className="h-5 w-5 shrink-0 accent-brand"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

function anchorDateHint(period: BudgetPeriod): string {
  if (period === 'weekly') return 'The weekday your weekly budget resets.';
  if (period === 'biweekly') return 'The start of each two-week budget window.';
  if (period === 'custom') return 'When the first custom period begins.';
  return '';
}

export default function BudgetsSettings() {
  const dispatch = useAppDispatch();
  const { budgets, categories, accounts, transactions, settings } = useAppSelector((s) => s.app);
  const currency = settings.currency;
  const currencySymbol = getCurrencySymbol(currency);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState<BudgetDraft>(() => toDraft(null));
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeBudgets = useMemo(
    () => budgets.filter((b) => b.active),
    [budgets],
  );
  const inactiveBudgets = useMemo(
    () => budgets.filter((b) => !b.active),
    [budgets],
  );

  const canSave = useMemo(() => {
    const name = draft.name.trim();
    const amount = Number.parseFloat(draft.amount);
    if (!name) return false;
    if (!Number.isFinite(amount) || amount <= 0) return false;
    if (draft.period === 'custom') {
      const days = Number.parseInt(draft.customDays, 10);
      if (!Number.isFinite(days) || days < 1) return false;
    }
    return true;
  }, [draft]);

  const draftPreviewAmount = Number.parseFloat(draft.amount);
  const draftStyles = categoryStyles[draft.color];
  const draftPeriodLabel = draft.period === 'custom'
    ? `Every ${draft.customDays || '?'} days`
    : PERIOD_OPTIONS.find((opt) => opt.value === draft.period)?.label ?? draft.period;

  const openCreate = () => {
    setDraft(toDraft(null));
    setError(null);
    setSheetOpen(true);
  };

  const openEdit = (budget: Budget) => {
    setDraft(toDraft(budget));
    setError(null);
    setSheetOpen(true);
  };

  const save = async () => {
    const name = draft.name.trim();
    const amount = Number.parseFloat(draft.amount);
    if (!name) {
      setError('Name is required.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid budget amount.');
      return;
    }
    if (draft.period === 'custom') {
      const days = Number.parseInt(draft.customDays, 10);
      if (!Number.isFinite(days) || days < 1) {
        setError('Custom period needs at least 1 day.');
        return;
      }
    }

    setBusy(true);
    setError(null);
    try {
      await dispatch(
        upsertBudget({
          id: draft.id,
          name,
          amount,
          period: draft.period,
          customDays: draft.period === 'custom' ? Number.parseInt(draft.customDays, 10) : undefined,
          anchorDate: draft.anchorDate || todayYmd(),
          categoryIds: draft.categoryIds,
          accountIds: draft.accountIds,
          includeTypes: draft.includeTransfer ? ['expense', 'transfer'] : ['expense'],
          rolloverEnabled: draft.rolloverEnabled,
          icon: draft.icon,
          color: draft.color,
          active: draft.active,
        }),
      ).unwrap();
      setSheetOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save budget.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    setBusy(true);
    try {
      await dispatch(removeBudget(deleteId)).unwrap();
      setDeleteId(null);
      if (draft.id === deleteId) setSheetOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const renderBudgetCard = (budget: Budget) => {
    const spent = computeBudgetSpent(budget, transactions);
    const limit = getBudgetLimit(budget, transactions);
    const left = limit - spent;
    const filterBits: string[] = [];
    if (budget.categoryIds?.length) {
      filterBits.push(
        budget.categoryIds.length === 1
          ? categories.find((c) => c.id === budget.categoryIds![0])?.name ?? '1 category'
          : `${budget.categoryIds.length} categories`,
      );
    }
    if (budget.accountIds?.length) {
      filterBits.push(
        budget.accountIds.length === 1
          ? accounts.find((a) => a.id === budget.accountIds![0])?.name ?? '1 account'
          : `${budget.accountIds.length} accounts`,
      );
    }
    if (!filterBits.length) filterBits.push('All spending');

    const money = (value: number) => formatCurrency(value, currency, { maximumFractionDigits: 0 });

    return (
      <button
        key={budget.id}
        type="button"
        onClick={() => openEdit(budget)}
        className="w-full rounded-xl px-2 py-3 text-left hover:bg-surface-2"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-fg text-[16px] font-medium">{budget.name}</span>
          <span
            className={clsx(
              'shrink-0 text-[16px] font-semibold tabular-nums',
              left < 0 ? 'text-danger' : 'text-fg',
            )}
          >
            {left < 0 ? `${money(-left)} over` : `${money(left)} left`}
          </span>
        </span>
        <span className="my-2 block">
          <BudgetBar spent={spent} limit={limit} />
        </span>
        <span className="block text-muted text-[14px] tabular-nums">
          {money(spent)} of {money(limit)}, {formatWindowLabel(budget)}
          {limit > budget.amount ? `, ${money(limit - budget.amount)} carried over` : null}
        </span>
        <span className="block truncate text-muted text-[14px]">{filterBits.join(', ')}</span>
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Budgets"
        back={{ to: '/settings', label: 'Back to settings' }}
        actions={
          <Button size="sm" onClick={openCreate}>
            Add budget
          </Button>
        }
      />

      {budgets.length === 0 ? (
        <Card>
          <EmptyState
            icon="account_balance_wallet"
            title="No budgets yet"
            description="Create weekly, monthly, or custom budgets. Leave categories and accounts empty to include everything."
          />
          <Button fullWidth className="mt-2" onClick={openCreate}>
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">add</span>
            Create budget
          </Button>
        </Card>
      ) : (
        <>
          {activeBudgets.length > 0 ? (
            <Card padding="none" className="p-2">
              {activeBudgets.map(renderBudgetCard)}
            </Card>
          ) : null}
          {inactiveBudgets.length > 0 ? (
            <div>
              <h2 className="text-h2 font-semibold text-fg mb-3 px-1">Inactive</h2>
              <Card padding="none" className="p-2">
                {inactiveBudgets.map(renderBudgetCard)}
              </Card>
            </div>
          ) : null}
        </>
      )}

      <Card>
        <label className="flex items-center justify-between gap-4">
          <span className="min-w-0">
            <span className="block text-fg text-[16px] font-medium">Month starts on day</span>
            <span className="block text-muted text-[14px]">
              Pick your payday to budget from salary to salary. Used by monthly budgets, Home and
              Insights.
            </span>
          </span>
          <select
            className="input-field !w-24 shrink-0"
            value={settings.monthStartDay ?? 1}
            onChange={(event) =>
              void dispatch(updateSettings({ monthStartDay: Number(event.target.value) }))
            }
          >
            {Array.from({ length: LAST_START_DAY }, (_, i) => i + 1).map((day) => (
              <option key={day} value={day}>
                {day}
              </option>
            ))}
          </select>
        </label>
      </Card>

      <BottomSheet
        open={sheetOpen}
        onClose={() => {
          if (!busy) setSheetOpen(false);
        }}
        title={draft.id ? 'Edit budget' : 'New budget'}
        maxWidthClassName="max-w-lg"
      >
        <div className="px-5 pb-5 flex flex-col gap-5">
          <div className="rounded-2xl border border-border bg-surface-2 p-4">
            <div className="flex items-center gap-3">
              <div
                className={clsx(
                  'w-11 h-11 rounded-2xl flex items-center justify-center border shrink-0',
                  draftStyles.bg,
                  draftStyles.border,
                )}
              >
                <span aria-hidden="true" className={clsx('material-symbols-outlined', draftStyles.text)}>
                  {draft.icon}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-fg font-semibold truncate">
                  {draft.name.trim() || 'Budget name'}
                </div>
                <div className="text-muted text-[13px] mt-0.5">
                  {draftPeriodLabel}
                  {draft.categoryIds.length || draft.accountIds.length
                    ? `, ${[
                        draft.categoryIds.length
                          ? `${draft.categoryIds.length} categor${draft.categoryIds.length === 1 ? 'y' : 'ies'}`
                          : null,
                        draft.accountIds.length
                          ? `${draft.accountIds.length} account${draft.accountIds.length === 1 ? '' : 's'}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(', ')}`
                    : ', all spending'}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-fg font-semibold tabular-nums text-[14px]">
                  {Number.isFinite(draftPreviewAmount) && draftPreviewAmount > 0
                    ? formatCurrency(draftPreviewAmount, currency, { maximumFractionDigits: 0 })
                    : `${currencySymbol}0`}
                </div>
                <div className="text-muted text-[13px]">limit</div>
              </div>
            </div>
          </div>

          <label className="flex flex-col gap-2">
            <span className="text-fg text-[14px] font-medium">Name</span>
            <input
              className="input-field"
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              placeholder="e.g. Groceries, Dining out"
              autoFocus
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-2">
              <span className="text-fg text-[14px] font-medium">Amount</span>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted text-[14px] pointer-events-none">
                  {currencySymbol}
                </span>
                <input
                  className="input-field pl-9 tabular-nums"
                  inputMode="decimal"
                  value={draft.amount}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      amount: e.target.value.replace(/[^\d.]/g, ''),
                    }))
                  }
                  placeholder="0"
                />
              </div>
            </label>

            <label className="flex flex-col gap-2">
              <span className="text-fg text-[14px] font-medium">Period</span>
              <select
                className="input-field"
                value={draft.period}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, period: e.target.value as BudgetPeriod }))
                }
              >
                {PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {draft.period === 'custom' ? (
            <label className="flex flex-col gap-2">
              <span className="text-fg text-[14px] font-medium">Days per period</span>
              <input
                className="input-field tabular-nums"
                inputMode="numeric"
                value={draft.customDays}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    customDays: e.target.value.replace(/[^\d]/g, ''),
                  }))
                }
                placeholder="30"
              />
            </label>
          ) : null}

          {(draft.period === 'weekly' ||
            draft.period === 'biweekly' ||
            draft.period === 'custom') && (
            <label className="flex flex-col gap-2">
              <span className="text-fg text-[14px] font-medium">Anchor date</span>
              <input
                type="date"
                className="input-field"
                value={draft.anchorDate}
                onChange={(e) => setDraft((d) => ({ ...d, anchorDate: e.target.value }))}
              />
              <span className="text-subtle text-[13px]">{anchorDateHint(draft.period)}</span>
            </label>
          )}

          <div>
            <p className="section-label mb-1">What to track</p>
            <p className="text-subtle text-[13px] mb-3">
              Leave categories and accounts empty to include all spending.
            </p>

            <p className="text-fg text-[14px] font-medium mb-2">Categories</p>
            {categories.length === 0 ? (
              <p className="text-muted text-[14px]">Create a category in Settings first.</p>
            ) : (
              <PickerRail>
                {categories.map((category) => {
                  const active = draft.categoryIds.includes(category.id);
                  return (
                    <PickerTile
                      key={category.id}
                      active={active}
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          categoryIds: toggleId(d.categoryIds, category.id),
                        }))
                      }
                      icon={category.icon}
                      label={category.name}
                    />
                  );
                })}
              </PickerRail>
            )}

            <p className="text-fg text-[14px] font-medium mb-2 mt-4">Accounts</p>
            {accounts.length === 0 ? (
              <p className="text-muted text-[14px]">Add an account in Settings first.</p>
            ) : (
              <PickerRail>
                {accounts.map((account) => {
                  const active = draft.accountIds.includes(account.id);
                  return (
                    <PickerTile
                      key={account.id}
                      active={active}
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          accountIds: toggleId(d.accountIds, account.id),
                        }))
                      }
                      icon={account.icon}
                      label={account.name}
                    />
                  );
                })}
              </PickerRail>
            )}
          </div>

          <div>
            <p className="section-label mb-2">Options</p>
            <div className="rounded-2xl border border-border bg-surface-2 divide-y divide-border overflow-hidden">
              <ToggleRow
                label="Include transfers"
                description="Count transfer transactions toward this budget."
                checked={draft.includeTransfer}
                onChange={(checked) => setDraft((d) => ({ ...d, includeTransfer: checked }))}
              />
              <ToggleRow
                label="Carry over what’s left"
                description="Unspent money is added to the next period, starting with this one. Overspending isn’t."
                checked={draft.rolloverEnabled}
                onChange={(checked) => setDraft((d) => ({ ...d, rolloverEnabled: checked }))}
              />
              <ToggleRow
                label="Active"
                description="Paused budgets stay saved but are not tracked."
                checked={draft.active}
                onChange={(checked) => setDraft((d) => ({ ...d, active: checked }))}
              />
            </div>
          </div>

          <div>
            <p className="section-label mb-2">Appearance</p>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <span className="text-fg text-[14px] font-medium">Icon</span>
                <div className="flex flex-wrap gap-2">
                  {BUDGET_ICON_OPTIONS.map((icon) => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, icon }))}
                      className={clsx(
                        'h-10 w-10 rounded-xl border flex items-center justify-center transition-colors',
                        draft.icon === icon
                          ? 'border-brand/40 bg-brand-muted'
                          : 'border-border bg-surface-2 hover:bg-elevated',
                      )}
                      aria-label={icon.replace(/_/g, ' ')}
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-muted">
                        {icon}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-fg text-[14px] font-medium">Color</span>
                <div className="flex gap-2">
                  {COLOR_OPTIONS.map((color) => {
                    const styles = categoryStyles[color];
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, color }))}
                        className={clsx(
                          'flex-1 py-2 rounded-xl border text-[13px] font-medium capitalize transition-colors',
                          draft.color === color
                            ? `${styles.border} ${styles.bg} text-fg`
                            : 'border-border text-muted hover:bg-surface-2',
                        )}
                      >
                        {color}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {error ? <p className="text-danger text-[13px]">{error}</p> : null}

          <div className="flex gap-2 pt-1">
            {draft.id ? (
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => setDeleteId(draft.id!)}
              >
                Delete
              </Button>
            ) : null}
            <Button
              className="flex-1"
              disabled={busy || !canSave}
              onClick={() => void save()}
            >
              {busy ? 'Saving…' : draft.id ? 'Save changes' : 'Create budget'}
            </Button>
          </div>
        </div>
      </BottomSheet>

      <ConfirmDialog
        open={deleteId != null}
        title="Delete budget?"
        description="This removes the budget rule. Your transactions stay unchanged."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        loading={busy}
        onConfirm={() => void confirmDelete()}
        onClose={() => {
          if (!busy) setDeleteId(null);
        }}
      />
    </div>
  );
}

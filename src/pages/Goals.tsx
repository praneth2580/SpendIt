import { useState } from 'react';
import clsx from 'clsx';
import { v4 as uuidv4 } from 'uuid';
import BottomSheet from '../components/BottomSheet';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { formatCurrency } from '../lib/format';
import { getGoalProgress } from '../lib/goals';
import { parseDay, toDay } from '../lib/loans';
import { removeGoal, upsertGoal } from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import type { Goal } from '../store/types';

const ICONS = ['savings', 'two_wheeler', 'directions_car', 'flight', 'home', 'school', 'devices', 'favorite'];

function monthYear(day: string): string {
  return parseDay(day).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

export default function Goals() {
  const { goals, accounts, settings } = useAppSelector((state) => state.app);
  const [editing, setEditing] = useState<Goal | 'new' | null>(null);
  const [adding, setAdding] = useState<Goal | null>(null);
  const money = (value: number) =>
    formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Goals"
        back={{ to: '/', label: 'Back to home' }}
        actions={
          <Button size="sm" onClick={() => setEditing('new')}>
            Add goal
          </Button>
        }
      />

      {goals.length === 0 ? (
        <Card>
          <EmptyState
            icon="savings"
            title="No goals yet"
            description="Save towards a bike, a trip or a safety net, and see how much to put aside each month."
          />
          <div className="flex justify-center pb-4">
            <Button onClick={() => setEditing('new')}>Add a goal</Button>
          </div>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {goals.map((goal) => {
            const progress = getGoalProgress(goal, accounts);
            const account = accounts.find((a) => a.id === goal.accountId);
            return (
              <Card key={goal.id} className="flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="material-symbols-outlined mt-0.5 text-[26px] text-brand">
                    {goal.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-fg text-[16px] font-semibold truncate">{goal.name}</p>
                    <p className="text-muted text-[14px]">
                      {money(progress.saved)} of {money(goal.target)}
                      {goal.targetDate ? ` · by ${monthYear(goal.targetDate)}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditing(goal)}
                    aria-label={`Edit ${goal.name}`}
                    className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-2"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[20px]">edit</span>
                  </button>
                </div>
                <div
                  className="h-2.5 overflow-hidden rounded-full bg-surface-2"
                  role="progressbar"
                  aria-valuenow={Math.round(progress.share * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${goal.name} progress`}
                >
                  <div
                    className={clsx('h-full rounded-full', progress.reached ? 'bg-success' : 'bg-brand')}
                    style={{ width: `${progress.share * 100}%` }}
                  />
                </div>
                <p className="text-[15px] text-fg">
                  {progress.reached
                    ? 'Reached. Well done!'
                    : progress.late
                      ? `${money(progress.left)} still to go, and the date has passed.`
                      : progress.perMonth
                        ? `Put aside ${money(progress.perMonth)} a month to make it.`
                        : `${money(progress.left)} to go.`}
                </p>
                {account ? (
                  <p className="text-muted text-[14px]">Follows the balance of {account.name}.</p>
                ) : (
                  <Button variant="secondary" size="sm" onClick={() => setAdding(goal)}>
                    <span aria-hidden="true" className="material-symbols-outlined text-[20px]">add</span>
                    Add money
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={editing !== null}
        title={editing === 'new' ? 'New goal' : 'Edit goal'}
        onClose={() => setEditing(null)}
      >
        {editing !== null ? (
          <GoalForm
            key={editing === 'new' ? 'new' : editing.id}
            goal={editing === 'new' ? undefined : editing}
            onDone={() => setEditing(null)}
          />
        ) : null}
      </BottomSheet>

      <BottomSheet open={adding !== null} title="Add money" onClose={() => setAdding(null)}>
        {adding ? <ContributionForm goal={adding} onDone={() => setAdding(null)} /> : null}
      </BottomSheet>
    </div>
  );
}

function GoalForm({ goal, onDone }: { goal?: Goal; onDone: () => void }) {
  const dispatch = useAppDispatch();
  const accounts = useAppSelector((state) => state.app.accounts);
  const [name, setName] = useState(goal?.name ?? '');
  const [target, setTarget] = useState(goal ? String(goal.target) : '');
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? '');
  const [accountId, setAccountId] = useState(goal?.accountId ?? '');
  const [icon, setIcon] = useState(goal?.icon ?? ICONS[0]!);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const amount = Number(target);
  const valid = name.trim() !== '' && Number.isFinite(amount) && amount > 0;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    setSaving(true);
    try {
      await dispatch(
        upsertGoal({
          id: goal?.id,
          name,
          target: amount,
          targetDate: targetDate || undefined,
          accountId: accountId || undefined,
          contributions: goal?.contributions,
          icon,
        }),
      ).unwrap();
      onDone();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-4 p-4 pt-0">
      <div className="flex flex-col gap-2">
        <label htmlFor="goal-name" className="text-fg text-[14px] font-medium">
          What for
        </label>
        <input
          id="goal-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. New bike"
          className="input-field"
        />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-fg text-[14px] font-medium">Icon</span>
        <div className="flex flex-wrap gap-2">
          {ICONS.map((option) => (
            <button
              key={option}
              type="button"
              aria-label={option.replace(/_/g, ' ')}
              aria-pressed={icon === option}
              onClick={() => setIcon(option)}
              className={clsx(
                'flex h-11 w-11 items-center justify-center rounded-xl border',
                icon === option ? 'border-brand bg-brand-muted text-brand' : 'border-border text-muted',
              )}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[22px]">{option}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <label htmlFor="goal-target" className="text-fg text-[14px] font-medium">
            Amount
          </label>
          <input
            id="goal-target"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            className="input-field"
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="goal-date" className="text-fg text-[14px] font-medium">
            By (optional)
          </label>
          <input
            id="goal-date"
            type="date"
            value={targetDate}
            min={toDay(new Date())}
            onChange={(event) => setTargetDate(event.target.value)}
            className="input-field"
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="goal-account" className="text-fg text-[14px] font-medium">
          Saved in
        </label>
        <select
          id="goal-account"
          value={accountId}
          onChange={(event) => setAccountId(event.target.value)}
          className="input-field"
        >
          <option value="">I’ll add money by hand</option>
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </select>
        <p className="text-muted text-[13px]">
          {accountId
            ? 'Progress is this account’s balance, so use an account kept for this goal.'
            : 'Tap “Add money” on the goal whenever you put some aside.'}
        </p>
      </div>
      <div className="flex gap-2 pt-2">
        {goal ? (
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            Delete
          </Button>
        ) : null}
        <Button type="submit" fullWidth disabled={saving || !valid}>
          {saving ? 'Saving…' : goal ? 'Save' : 'Add goal'}
        </Button>
      </div>
      {goal ? (
        <ConfirmDialog
          open={confirmDelete}
          title="Delete goal?"
          description={`“${goal.name}” and the money added to it by hand will be removed. Your accounts and transactions don’t change.`}
          confirmLabel="Delete"
          cancelLabel="Keep"
          onConfirm={() => {
            void dispatch(removeGoal(goal.id));
            setConfirmDelete(false);
            onDone();
          }}
          onClose={() => setConfirmDelete(false)}
        />
      ) : null}
    </form>
  );
}

function ContributionForm({ goal, onDone }: { goal: Goal; onDone: () => void }) {
  const dispatch = useAppDispatch();
  const currency = useAppSelector((state) => state.app.settings.currency);
  const [amount, setAmount] = useState('');
  const [takeOut, setTakeOut] = useState(false);
  const value = Number(amount);
  const valid = Number.isFinite(value) && value > 0;
  const history = [...(goal.contributions ?? [])].reverse().slice(0, 5);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    await dispatch(
      upsertGoal({
        ...goal,
        contributions: [
          ...(goal.contributions ?? []),
          { id: uuidv4(), date: toDay(new Date()), amount: takeOut ? -value : value },
        ],
      }),
    ).unwrap();
    onDone();
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-4 p-4 pt-0">
      <div className="flex p-1 rounded-xl bg-surface-2">
        {[false, true].map((out) => (
          <button
            key={String(out)}
            type="button"
            onClick={() => setTakeOut(out)}
            className={clsx(
              'flex-1 h-10 rounded-lg text-[15px] font-semibold',
              takeOut === out ? 'bg-surface text-fg shadow-card' : 'text-muted',
            )}
          >
            {out ? 'Take out' : 'Put in'}
          </button>
        ))}
      </div>
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        autoFocus
        aria-label="Amount"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        className="input-field"
      />
      <p className="text-muted text-[13px]">
        This only counts towards the goal. To move the money between accounts, add a transfer too.
      </p>
      <Button type="submit" fullWidth disabled={!valid}>
        {takeOut ? 'Take out' : 'Add'}
      </Button>
      {history.length > 0 ? (
        <ul className="flex flex-col gap-1 text-[14px]">
          {history.map((c) => (
            <li key={c.id} className="flex justify-between text-muted">
              <span>{parseDay(c.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
              <span className="tabular-nums">
                {formatCurrency(c.amount, currency, { showSign: true, maximumFractionDigits: 0 })}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}

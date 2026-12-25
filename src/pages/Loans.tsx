import { useState } from 'react';
import clsx from 'clsx';
import BottomSheet from '../components/BottomSheet';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { formatCurrency } from '../lib/format';
import { computeEmi, getLoanStatus, loanSchedule, toDay } from '../lib/loans';
import { removeLoan, upsertLoan, upsertRecurringRule } from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import type { Category, Loan, RecurringRule } from '../store/types';

const monthYear = (date: Date) => date.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

/** "EMI", "Loans", then "Bills", so EMIs land somewhere sensible. */
function defaultCategory(categories: Category[]): string {
  return (
    categories.find((c) => /\b(emi|loans?)\b/i.test(c.name)) ??
    categories.find((c) => /bills?/i.test(c.name)) ??
    categories[0]
  )?.id ?? '';
}

export default function Loans() {
  const { loans, settings } = useAppSelector((state) => state.app);
  const [editing, setEditing] = useState<Loan | 'new' | null>(null);
  const [schedule, setSchedule] = useState<Loan | null>(null);
  const money = (value: number) =>
    formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Loans"
        back={{ to: '/', label: 'Back to home' }}
        actions={
          <Button size="sm" onClick={() => setEditing('new')}>
            Add loan
          </Button>
        }
      />

      {loans.length === 0 ? (
        <Card>
          <EmptyState
            icon="real_estate_agent"
            title="No loans"
            description="Add a home, car or personal loan to see what’s still owed, the interest, and when it ends."
          />
          <div className="flex justify-center pb-4">
            <Button onClick={() => setEditing('new')}>Add a loan</Button>
          </div>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {loans.map((loan) => {
            const status = getLoanStatus(loan);
            const done = status.total > 0 && status.paid >= status.total;
            return (
              <Card key={loan.id} className="flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-fg text-[16px] font-semibold truncate">{loan.name}</p>
                    <p className="text-muted text-[14px] truncate">
                      {[loan.lender, `${loan.annualRate}% a year`].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditing(loan)}
                    aria-label={`Edit ${loan.name}`}
                    className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-2"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[20px]">edit</span>
                  </button>
                </div>
                <div>
                  <p className="text-muted text-[14px]">{done ? 'Paid off' : 'Still owed'}</p>
                  <p className="text-fg text-[1.75rem] leading-tight font-semibold tabular-nums">
                    {money(status.outstanding)}
                  </p>
                </div>
                {status.neverEnds ? (
                  <p className="text-danger text-[15px]">
                    An EMI of {money(status.emi)} doesn’t cover the interest, so this loan never ends.
                    Check the amounts.
                  </p>
                ) : (
                  <>
                    <div
                      className="h-2.5 overflow-hidden rounded-full bg-surface-2"
                      role="progressbar"
                      aria-valuenow={status.paid}
                      aria-valuemin={0}
                      aria-valuemax={status.total}
                      aria-label={`${loan.name}: ${status.paid} of ${status.total} EMIs`}
                    >
                      <div
                        className={clsx('h-full rounded-full', done ? 'bg-success' : 'bg-brand')}
                        style={{ width: `${(status.paid / Math.max(1, status.total)) * 100}%` }}
                      />
                    </div>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[14px]">
                      <div>
                        <dt className="text-muted">EMI</dt>
                        <dd className="text-fg font-medium tabular-nums">{money(status.emi)}</dd>
                      </div>
                      <div>
                        <dt className="text-muted">Paid</dt>
                        <dd className="text-fg font-medium tabular-nums">
                          {status.paid} of {status.total}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted">Interest so far</dt>
                        <dd className="text-fg font-medium tabular-nums">
                          {money(status.interestPaid)} of {money(status.totalInterest)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted">{done ? 'Ended' : 'Ends'}</dt>
                        <dd className="text-fg font-medium">
                          {status.endsOn ? monthYear(status.endsOn) : '—'}
                        </dd>
                      </div>
                    </dl>
                    {status.next ? (
                      <p className="text-[15px] text-fg">
                        Next EMI on{' '}
                        {status.next.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                        : {money(status.next.principal)} off the loan, {money(status.next.interest)}{' '}
                        interest.
                      </p>
                    ) : null}
                    <Button variant="secondary" size="sm" onClick={() => setSchedule(loan)}>
                      See every EMI
                    </Button>
                  </>
                )}
              </Card>
            );
          })}
        </div>
      )}
      <p className="text-muted text-[14px] px-1 -mt-3">
        EMIs are counted as paid on their dates. Extra payments and rate changes aren’t included;
        edit the loan with the bank’s latest figures when they happen.
      </p>

      <BottomSheet
        open={editing !== null}
        title={editing === 'new' ? 'New loan' : 'Edit loan'}
        onClose={() => setEditing(null)}
      >
        {editing !== null ? (
          <LoanForm
            key={editing === 'new' ? 'new' : editing.id}
            loan={editing === 'new' ? undefined : editing}
            onDone={() => setEditing(null)}
          />
        ) : null}
      </BottomSheet>

      <BottomSheet open={schedule !== null} title={schedule?.name ?? 'Schedule'} onClose={() => setSchedule(null)}>
        {schedule ? <Schedule loan={schedule} /> : null}
      </BottomSheet>
    </div>
  );
}

function Schedule({ loan }: { loan: Loan }) {
  const currency = useAppSelector((state) => state.app.settings.currency);
  const paid = getLoanStatus(loan).paid;
  const money = (value: number) => formatCurrency(value, currency, { maximumFractionDigits: 0 });
  return (
    <div className="max-h-[70dvh] overflow-y-auto px-4 pb-4">
      <table className="w-full text-[14px] tabular-nums">
        <thead className="sticky top-0 bg-elevated text-muted">
          <tr>
            <th className="py-2 text-left font-medium">Date</th>
            <th className="py-2 text-right font-medium">Interest</th>
            <th className="py-2 text-right font-medium">Principal</th>
            <th className="py-2 text-right font-medium">Left</th>
          </tr>
        </thead>
        <tbody>
          {loanSchedule(loan).map((p) => (
            <tr
              key={p.number}
              className={clsx(
                'border-t border-border',
                p.number <= paid ? 'text-muted' : 'text-fg',
                p.number === paid + 1 && 'font-semibold',
              )}
            >
              <td className="py-2">{monthYear(p.date)}</td>
              <td className="py-2 text-right">{money(p.interest)}</td>
              <td className="py-2 text-right">{money(p.principal)}</td>
              <td className="py-2 text-right">{money(p.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LoanForm({ loan, onDone }: { loan?: Loan; onDone: () => void }) {
  const dispatch = useAppDispatch();
  const { accounts, categories, recurringRules, settings } = useAppSelector((state) => state.app);
  const rule = recurringRules.find((r) => r.id === loan?.recurringRuleId);
  const [name, setName] = useState(loan?.name ?? '');
  const [lender, setLender] = useState(loan?.lender ?? '');
  const [principal, setPrincipal] = useState(loan ? String(loan.principal) : '');
  const [rate, setRate] = useState(loan ? String(loan.annualRate) : '');
  const [months, setMonths] = useState(loan ? String(loan.tenureMonths) : '');
  const [firstEmiOn, setFirstEmiOn] = useState(loan?.firstEmiOn ?? toDay(new Date()));
  const [emi, setEmi] = useState(loan?.emi ? String(loan.emi) : '');
  const [record, setRecord] = useState(!loan || Boolean(rule));
  const [accountId, setAccountId] = useState(rule?.accountId ?? accounts[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? defaultCategory(categories));
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const amount = Number(principal);
  const annualRate = Number(rate || 0);
  const tenure = Math.round(Number(months));
  const valid =
    name.trim() !== '' &&
    amount > 0 &&
    annualRate >= 0 &&
    annualRate < 100 &&
    tenure > 0 &&
    tenure <= 600 &&
    /^\d{4}-\d{2}-\d{2}$/.test(firstEmiOn) &&
    (!record || Boolean(accountId && categoryId));
  const worked = valid ? computeEmi(amount, annualRate, tenure) : 0;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    setSaving(true);
    try {
      const draft: Loan = {
        id: loan?.id ?? '',
        name,
        lender,
        principal: amount,
        annualRate,
        tenureMonths: tenure,
        firstEmiOn,
        emi: Number(emi) > 0 ? Number(emi) : undefined,
        createdAt: loan?.createdAt ?? '',
      };
      const status = getLoanStatus(draft);
      const endDate = status.endsOn ? toDay(status.endsOn) : undefined;
      let recurringRuleId = rule?.id;

      if (record && rule) {
        await dispatch(
          upsertRecurringRule({
            ...rule,
            name: `${name.trim()} EMI`,
            amount: status.emi,
            accountId,
            categoryId,
            endDate,
            active: true,
          }),
        ).unwrap();
      } else if (record && status.next) {
        // Starts at the next EMI; earlier ones were already paid outside the app.
        const nextRunAt = new Date(status.next.date);
        nextRunAt.setHours(10, 0, 0, 0);
        const before = new Set(recurringRules.map((r) => r.id));
        const rules: RecurringRule[] = await dispatch(
          upsertRecurringRule({
            name: `${name.trim()} EMI`,
            amount: status.emi,
            type: 'expense',
            categoryId,
            accountId,
            cadence: 'monthly',
            interval: 1,
            startDate: firstEmiOn,
            nextRunAt: nextRunAt.toISOString(),
            endDate,
            active: true,
          }),
        ).unwrap();
        recurringRuleId = rules.find((r) => !before.has(r.id))?.id;
      } else if (!record && rule) {
        await dispatch(upsertRecurringRule({ ...rule, active: false })).unwrap();
        recurringRuleId = undefined;
      }

      await dispatch(
        upsertLoan({
          id: loan?.id,
          name: draft.name,
          lender: draft.lender,
          principal: draft.principal,
          annualRate: draft.annualRate,
          tenureMonths: draft.tenureMonths,
          firstEmiOn: draft.firstEmiOn,
          emi: draft.emi,
          recurringRuleId,
        }),
      ).unwrap();
      onDone();
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!loan) return;
    if (rule?.active) await dispatch(upsertRecurringRule({ ...rule, active: false })).unwrap();
    await dispatch(removeLoan(loan.id)).unwrap();
    setConfirmDelete(false);
    onDone();
  };

  const field = 'flex flex-col gap-2';
  const label = 'text-fg text-[14px] font-medium';

  return (
    <form onSubmit={save} className="flex flex-col gap-4 p-4 pt-0">
      <div className="grid grid-cols-2 gap-3">
        <div className={field}>
          <label htmlFor="loan-name" className={label}>
            Name
          </label>
          <input
            id="loan-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Home loan"
            className="input-field"
          />
        </div>
        <div className={field}>
          <label htmlFor="loan-lender" className={label}>
            Lender (optional)
          </label>
          <input
            id="loan-lender"
            value={lender}
            onChange={(event) => setLender(event.target.value)}
            placeholder="e.g. SBI"
            className="input-field"
          />
        </div>
        <div className={field}>
          <label htmlFor="loan-principal" className={label}>
            Amount borrowed
          </label>
          <input
            id="loan-principal"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={principal}
            onChange={(event) => setPrincipal(event.target.value)}
            className="input-field"
          />
        </div>
        <div className={field}>
          <label htmlFor="loan-rate" className={label}>
            Interest, % a year
          </label>
          <input
            id="loan-rate"
            type="number"
            inputMode="decimal"
            min="0"
            max="99"
            step="0.01"
            value={rate}
            onChange={(event) => setRate(event.target.value)}
            placeholder="e.g. 8.5"
            className="input-field"
          />
        </div>
        <div className={field}>
          <label htmlFor="loan-months" className={label}>
            Months
          </label>
          <input
            id="loan-months"
            type="number"
            inputMode="numeric"
            min="1"
            max="600"
            step="1"
            value={months}
            onChange={(event) => setMonths(event.target.value)}
            placeholder="e.g. 240"
            className="input-field"
          />
        </div>
        <div className={field}>
          <label htmlFor="loan-first" className={label}>
            First EMI
          </label>
          <input
            id="loan-first"
            type="date"
            value={firstEmiOn}
            onChange={(event) => setFirstEmiOn(event.target.value)}
            className="input-field"
          />
        </div>
      </div>
      {tenure >= 12 ? (
        <p className="-mt-2 text-muted text-[13px]">
          {tenure} months is {Math.floor(tenure / 12)} {Math.floor(tenure / 12) === 1 ? 'year' : 'years'}
          {tenure % 12 ? ` and ${tenure % 12} months` : ''}.
        </p>
      ) : null}
      <div className={field}>
        <label htmlFor="loan-emi" className={label}>
          EMI
        </label>
        <input
          id="loan-emi"
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          value={emi}
          onChange={(event) => setEmi(event.target.value)}
          placeholder={worked > 0 ? String(worked) : ''}
          className="input-field"
        />
        <p className="text-muted text-[13px]">
          {worked > 0
            ? `Worked out: ${formatCurrency(worked, settings.currency)}. Fill this in only if your bank charges a different amount.`
            : 'Worked out from the amount, interest and months.'}
        </p>
      </div>

      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
          checked={record}
          onChange={(event) => setRecord(event.target.checked)}
        />
        <span>
          <span className="block text-fg text-[16px] font-medium">Record each EMI as spending</span>
          <span className="block text-muted text-[14px]">
            Adds a monthly recurring payment from the next EMI on, and shows it in the bill calendar.
          </span>
        </span>
      </label>
      {record ? (
        <div className="grid grid-cols-2 gap-3">
          <div className={field}>
            <label htmlFor="loan-account" className={label}>
              Paid from
            </label>
            <select
              id="loan-account"
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              className="input-field"
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </div>
          <div className={field}>
            <label htmlFor="loan-category" className={label}>
              Category
            </label>
            <select
              id="loan-category"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className="input-field"
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : null}

      <div className="flex gap-2 pt-2">
        {loan ? (
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            Delete
          </Button>
        ) : null}
        <Button type="submit" fullWidth disabled={saving || !valid}>
          {saving ? 'Saving…' : loan ? 'Save' : 'Add loan'}
        </Button>
      </div>
      {loan ? (
        <ConfirmDialog
          open={confirmDelete}
          title="Delete loan?"
          description={`“${loan.name}” will be removed${rule?.active ? ' and its monthly EMI payment turned off' : ''}. EMIs already recorded stay as spending.`}
          confirmLabel="Delete"
          cancelLabel="Keep"
          onConfirm={() => void remove()}
          onClose={() => setConfirmDelete(false)}
        />
      ) : null}
    </form>
  );
}

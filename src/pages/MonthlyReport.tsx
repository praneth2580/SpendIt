import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import BudgetBar from '../components/BudgetBar';
import { Change } from '../components/charts';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { formatCurrency } from '../lib/format';
import { parseDay, toDay } from '../lib/loans';
import { getMonthLabel, getMonthStart } from '../lib/month';
import { printPage } from '../lib/print';
import { getMonthReport } from '../lib/reports';
import { useAppSelector } from '../store/hooks';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** The month in the address, or this one. */
function monthFrom(asked: string | null): Date {
  return getMonthStart(asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? parseDay(asked) : new Date());
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-h2 font-semibold text-fg px-1 mb-2">{title}</h2>
      <Card padding="none" className="p-2">
        {children}
      </Card>
    </section>
  );
}

function Row({ to, label, detail, value }: { to?: string; label: string; detail?: React.ReactNode; value: React.ReactNode }) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-fg text-[16px] font-medium truncate">{label}</span>
        {detail ? <span className="block text-muted text-[14px] truncate">{detail}</span> : null}
      </span>
      <span className="shrink-0 text-right text-fg text-[16px] font-semibold tabular-nums">{value}</span>
    </>
  );
  return to ? (
    <Link to={to} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2">
      {body}
    </Link>
  ) : (
    <div className="flex items-center gap-3 px-2 py-2.5">{body}</div>
  );
}

export default function MonthlyReport() {
  const { transactions, categories, budgets, settings } = useAppSelector((state) => state.app);
  const [params, setParams] = useSearchParams();
  const [printing, setPrinting] = useState(false);
  const asked = params.get('month');
  const month = monthFrom(asked);
  // The React compiler keeps this from being worked out again on every render.
  const report = getMonthReport({ transactions, categories, budgets }, month);
  const money = (value: number) => formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });
  const label = getMonthLabel(month);
  const isLatest = getMonthStart(new Date()).getTime() === month.getTime();
  const last = new Date(report.end);
  last.setDate(last.getDate() - 1);
  const range = `preset=custom&start=${toDay(report.start)}&end=${toDay(last)}`;
  const empty = report.count === 0 && report.income === 0;
  const largest = report.categories[0]?.spent || 1;

  const go = (shift: number) => setParams({ month: toDay(getMonthStart(month, shift)) }, { replace: true });

  const savePdf = async () => {
    setPrinting(true);
    try {
      await printPage(`SpendIt report ${label}`);
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="print:hidden">
        <PageHeader
          title="Monthly report"
          back={{ to: '/stats', label: 'Back to insights' }}
          actions={
            <Button size="sm" variant="secondary" disabled={printing || empty} onClick={() => void savePdf()}>
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">picture_as_pdf</span>
              Save PDF
            </Button>
          }
        />
      </div>
      <div className="hidden print:block">
        <p className="text-muted text-[14px]">SpendIt · Monthly report</p>
        <h1 className="page-title">{label}</h1>
      </div>

      <div className="flex items-center gap-2 print:hidden">
        <button
          type="button"
          onClick={() => go(-1)}
          aria-label="Previous month"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-fg hover:bg-surface"
        >
          <span aria-hidden="true" className="material-symbols-outlined">chevron_left</span>
        </button>
        <h2 className="min-w-0 flex-1 text-center text-h2 font-semibold text-fg">{label}</h2>
        <button
          type="button"
          onClick={() => go(1)}
          disabled={isLatest}
          aria-label="Next month"
          className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-fg hover:bg-surface disabled:opacity-30"
        >
          <span aria-hidden="true" className="material-symbols-outlined">chevron_right</span>
        </button>
      </div>

      {empty ? (
        <Card>
          <EmptyState icon="summarize" title="Nothing in this month" description="Pick another month, or add what you spend." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start print:grid-cols-2">
          <div className="min-w-0 flex flex-col gap-6">
            <Card padding="none" className="p-5">
              <p className="text-muted text-[16px]">{report.current ? 'Spent so far' : 'Spent'}</p>
              <p className="text-[2.5rem] leading-tight font-semibold text-fg tabular-nums">{money(report.spent)}</p>
              <p className="text-muted text-[15px]">
                <Change now={report.spent} before={report.compare.previous} /> vs last month
                {report.compare.usual > 0 ? (
                  <>
                    {' · '}
                    <Change now={report.spent} before={report.compare.usual} /> vs your usual{' '}
                    {money(report.compare.usual)}
                  </>
                ) : null}
                {report.current ? ' by this day' : ''}
              </p>
              <dl className="mt-5 pt-4 border-t border-border grid grid-cols-3 gap-3">
                <div>
                  <dt className="text-muted text-[14px]">Money in</dt>
                  <dd className="text-fg text-[1.125rem] font-semibold tabular-nums">{money(report.income)}</dd>
                </div>
                <div>
                  <dt className="text-muted text-[14px]">{report.saved >= 0 ? 'Kept' : 'Overspent'}</dt>
                  <dd className={clsx('text-[1.125rem] font-semibold tabular-nums', report.saved >= 0 ? 'text-success' : 'text-danger')}>
                    {money(Math.abs(report.saved))}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted text-[14px]">Savings rate</dt>
                  <dd className="text-fg text-[1.125rem] font-semibold tabular-nums">
                    {report.savingsRate === undefined ? '—' : `${Math.round(report.savingsRate * 100)}%`}
                  </dd>
                </div>
              </dl>
            </Card>

            <Section title="Categories">
              {report.categories.length === 0 ? (
                <p className="px-2 py-4 text-muted text-[15px]">No spending in a category.</p>
              ) : (
                <ul>
                  {report.categories.map((row) => (
                    <li key={row.category.id}>
                      <Link
                        to={`/transactions?type=expense&cat=${row.category.id}&${range}`}
                        className="block rounded-xl px-2 py-2.5 hover:bg-surface-2"
                      >
                        <span className="flex items-baseline justify-between gap-3 text-[16px]">
                          <span className="min-w-0 truncate text-fg font-medium">{row.category.name}</span>
                          <span className="shrink-0 text-fg font-semibold tabular-nums">{money(row.spent)}</span>
                        </span>
                        <span className="mt-1.5 flex items-center gap-3">
                          <span aria-hidden="true" className="flex-1">
                            <span className="block h-2 rounded-r bg-brand" style={{ width: `${(row.spent / largest) * 100}%` }} />
                          </span>
                          {report.current ? null : (
                            <span className="w-12 text-right text-[13px]">
                              <Change now={row.spent} before={row.previous} />
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-muted text-[13px]">
                          Last month {money(row.previous)}
                          {row.usual > 0 ? ` · usually ${money(row.usual)}` : ''}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            {report.budgets.length > 0 ? (
              <Section title="Budgets">
                <ul className="flex flex-col gap-4 p-2">
                  {report.budgets.map(({ budget, spent, limit }) => (
                    <li key={budget.id}>
                      <span className="flex items-baseline justify-between gap-3 mb-1.5">
                        <span className="text-fg text-[16px] font-medium truncate">{budget.name}</span>
                        <span className={clsx('shrink-0 text-[15px] tabular-nums', spent > limit ? 'text-danger' : 'text-muted')}>
                          {spent > limit ? `${money(spent - limit)} over` : `${money(spent)} of ${money(limit)}`}
                        </span>
                      </span>
                      <BudgetBar spent={spent} limit={limit} />
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}
          </div>

          <div className="min-w-0 flex flex-col gap-6">
            <Section title="Biggest expenses">
              {report.biggest.map(({ tx, amount }) => (
                <Row
                  key={tx.id}
                  to={`/transactions/${tx.id}`}
                  label={tx.merchant}
                  detail={new Date(tx.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                  value={money(amount)}
                />
              ))}
            </Section>

            {report.merchants.length > 0 ? (
              <Section title="Where you spent most">
                {report.merchants.map((m) => (
                  <Row
                    key={m.key}
                    to={`/transactions?q=${encodeURIComponent(m.name)}&${range}`}
                    label={m.name}
                    detail={`${m.count} ${m.count === 1 ? 'payment' : 'payments'}`}
                    value={money(m.spent)}
                  />
                ))}
              </Section>
            ) : null}

            {report.newMerchants.length > 0 ? (
              <Section title="New this month">
                {report.newMerchants.map((m) => (
                  <Row
                    key={m.key}
                    to={`/transactions?q=${encodeURIComponent(m.name)}&${range}`}
                    label={m.name}
                    detail="Not paid in the 6 months before"
                    value={money(m.spent)}
                  />
                ))}
              </Section>
            ) : null}

            <Section title="Your days">
              <Row label="Average a day" detail={`Over ${report.days} days`} value={money(report.perDay)} />
              <Row label="Days without spending" value={report.noSpendDays} />
              {report.busiestWeekday !== undefined ? (
                <Row label="Spent most on" value={`${WEEKDAYS[report.busiestWeekday]}s`} />
              ) : null}
              <Row label="Expenses" value={report.count} />
            </Section>

            {report.tags.length > 0 ? (
              <Section title="Tags">
                {report.tags.slice(0, 5).map((t) => (
                  <Row key={t.tag} to={`/transactions?tag=${encodeURIComponent(t.tag)}&${range}`} label={`#${t.tag}`} value={money(t.spent)} />
                ))}
              </Section>
            ) : null}
          </div>
        </div>
      )}
      <p className="hidden print:block text-muted text-[12px]">
        Made by SpendIt on {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. Spending is after refunds.
      </p>
    </div>
  );
}

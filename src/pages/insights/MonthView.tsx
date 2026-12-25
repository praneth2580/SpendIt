import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import BudgetBar from '../../components/BudgetBar';
import EmptyState from '../../components/EmptyState';
import SmartInsights from '../../components/SmartInsights';
import Card from '../../components/ui/Card';
import { getPaymentSplit } from '../../lib/breakdown';
import { SERIES_COLORS } from '../../lib/chartColors';
import { formatCurrency } from '../../lib/format';
import { toDay } from '../../lib/loans';
import { getMonthLabel, getMonthStart } from '../../lib/month';
import { paymentMethodName } from '../../lib/payment';
import { getMonthlyTrend, getMonthReport } from '../../lib/reports';
import { useAppSelector } from '../../store/hooks';

const WEEKDAYS = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
const BARS = 6;
const CATEGORIES_SHOWN = 6;

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="px-1 mb-2">
        <h2 className="text-h2 font-semibold text-fg">{title}</h2>
        {hint ? <p className="text-muted text-[14px]">{hint}</p> : null}
      </div>
      <Card padding="none" className="p-2">
        {children}
      </Card>
    </section>
  );
}

/** "40% more than usual", only when the difference is worth mentioning. */
function versusUsual(now: number, usual: number): { text: string; up: boolean } | null {
  if (usual <= 0) return null;
  const change = (now - usual) / usual;
  if (Math.abs(change) < 0.15) return null;
  return { text: `${Math.round(Math.abs(change) * 100)}% ${change > 0 ? 'more' : 'less'} than usual`, up: change > 0 };
}

type MonthViewProps = {
  /** First day of the month shown */
  month: Date;
  onMonthChange: (month: Date) => void;
};

/** One month in plain words: what came in, what went out, where, and how it was paid. */
export default function MonthView({ month, onMonthChange }: MonthViewProps) {
  const { transactions, categories, budgets, accounts, settings } = useAppSelector((s) => s.app);
  const [allCategories, setAllCategories] = useState(false);
  const money = (value: number) => formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });
  const monthKey = toDay(month);

  const report = useMemo(
    () => getMonthReport({ transactions, categories, budgets }, new Date(`${monthKey}T00:00:00`)),
    [budgets, categories, monthKey, transactions],
  );
  const split = useMemo(
    () => getPaymentSplit(transactions, accounts, report.start, report.end),
    [accounts, report.end, report.start, transactions],
  );
  const recent = useMemo(() => getMonthlyTrend(transactions, BARS), [transactions]);
  const tallest = Math.max(1, ...recent.map((m) => m.spent));
  const latest = getMonthStart(new Date());
  const isLatest = latest.getTime() === report.start.getTime();
  const name = getMonthLabel(report.start, 'name');
  const range = `preset=custom&start=${toDay(report.start)}&end=${toDay(new Date(report.end.getTime() - 86_400_000))}`;
  const empty = report.count === 0 && report.income === 0;
  const compare = versusUsual(report.spent, report.compare.usual);
  const shownCategories = allCategories ? report.categories : report.categories.slice(0, CATEGORIES_SHOWN);
  const largest = report.categories[0]?.spent || 1;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onMonthChange(getMonthStart(report.start, -1))}
          aria-label="Previous month"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-fg hover:bg-surface print:hidden"
        >
          <span aria-hidden="true" className="material-symbols-outlined">chevron_left</span>
        </button>
        <h2 className="min-w-0 flex-1 text-center text-h2 font-semibold text-fg">{getMonthLabel(report.start)}</h2>
        <button
          type="button"
          onClick={() => onMonthChange(getMonthStart(report.start, 1))}
          disabled={isLatest}
          aria-label="Next month"
          className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-fg hover:bg-surface disabled:opacity-30 print:hidden"
        >
          <span aria-hidden="true" className="material-symbols-outlined">chevron_right</span>
        </button>
      </div>

      {empty ? (
        <Card>
          <EmptyState icon="bar_chart" title={`Nothing in ${name}`} description="Pick another month, or add what you spend." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start print:grid-cols-2">
          <div className="min-w-0 flex flex-col gap-6">
            <Card padding="none" className="p-5">
              <p className="text-muted text-[16px]">{report.current ? `Spent so far in ${name}` : `Spent in ${name}`}</p>
              <p className="text-[2.5rem] leading-tight font-semibold text-fg tabular-nums">{money(report.spent)}</p>
              <p className="text-[15px] text-muted">
                {compare ? (
                  <span className={compare.up ? 'text-danger' : 'text-success'}>{compare.text}</span>
                ) : report.compare.usual > 0 ? (
                  'About as much as usual'
                ) : (
                  'Not enough history to compare yet'
                )}
                {report.current && report.compare.usual > 0 ? ' by this day' : ''}
              </p>

              <dl className="mt-5 pt-4 border-t border-border grid grid-cols-3 gap-3">
                <div>
                  <dt className="text-muted text-[14px]">Came in</dt>
                  <dd className="text-fg text-[1.125rem] font-semibold tabular-nums">{money(report.income)}</dd>
                </div>
                <div>
                  <dt className="text-muted text-[14px]">{report.saved >= 0 ? 'Kept' : 'Overspent'}</dt>
                  <dd className={clsx('text-[1.125rem] font-semibold tabular-nums', report.saved >= 0 ? 'text-success' : 'text-danger')}>
                    {money(Math.abs(report.saved))}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted text-[14px]">Saved</dt>
                  <dd className="text-fg text-[1.125rem] font-semibold tabular-nums">
                    {report.savingsRate === undefined ? '—' : `${Math.max(0, Math.round(report.savingsRate * 100))}%`}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 grid grid-cols-6 gap-2 print:hidden" role="group" aria-label="Recent months">
                {recent.map((m) => {
                  const active = m.start.getTime() === report.start.getTime();
                  return (
                    <button
                      key={m.start.getTime()}
                      type="button"
                      aria-pressed={active}
                      aria-label={`${getMonthLabel(m.start)}: ${money(m.spent)} spent`}
                      onClick={() => onMonthChange(m.start)}
                      className="group flex flex-col items-center gap-1.5"
                    >
                      <span className="flex h-16 w-full items-end justify-center border-b border-border-strong">
                        <span
                          className={clsx('w-5 rounded-t', active ? 'bg-brand' : 'bg-brand/30 group-hover:bg-brand/50')}
                          style={{ height: `${(m.spent / tallest) * 100}%` }}
                        />
                      </span>
                      <span className={clsx('text-[13px]', active ? 'text-fg font-semibold' : 'text-muted')}>
                        {getMonthLabel(m.start, 'short').slice(0, 3)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>

            {report.current ? <SmartInsights /> : null}

            <Section title="Where it went" hint="Tap a category to see a year of it.">
              {report.categories.length === 0 ? (
                <p className="px-2 py-4 text-muted text-[15px]">No spending in a category.</p>
              ) : (
                <>
                  <ul>
                    {shownCategories.map((row) => {
                      // Half a month against whole months would mislead, so only once it's over.
                      const versus = report.current ? null : versusUsual(row.spent, row.usual);
                      return (
                        <li key={row.category.id}>
                          <Link
                            to={`/stats/category/${encodeURIComponent(row.category.id)}`}
                            className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-surface-2"
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-muted">
                              {row.category.icon}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-baseline justify-between gap-3 text-[16px]">
                                <span className="min-w-0 truncate text-fg font-medium">{row.category.name}</span>
                                <span className="shrink-0 text-fg font-semibold tabular-nums">{money(row.spent)}</span>
                              </span>
                              <span aria-hidden="true" className="mt-1.5 block h-2 rounded-r bg-brand" style={{ width: `${(row.spent / largest) * 100}%` }} />
                              {versus ? (
                                <span className={clsx('mt-1 block text-[13px]', versus.up ? 'text-danger' : 'text-success')}>
                                  {versus.text}
                                </span>
                              ) : null}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                  {report.categories.length > CATEGORIES_SHOWN ? (
                    <button
                      type="button"
                      onClick={() => setAllCategories((all) => !all)}
                      className="w-full py-2 text-brand text-[15px] font-semibold print:hidden"
                    >
                      {allCategories ? 'Show fewer' : `Show all ${report.categories.length}`}
                    </button>
                  ) : null}
                </>
              )}
            </Section>

            {split.total > 0 ? (
              <Section title="How you paid">
                <div className="p-2">
                  <div className="flex h-3 overflow-hidden rounded-full" aria-hidden="true">
                    {split.byMethod.map((m, i) => (
                      <span key={m.method} style={{ width: `${(m.amount / split.total) * 100}%`, background: SERIES_COLORS[i % SERIES_COLORS.length] }} />
                    ))}
                  </div>
                  <ul className="mt-3 flex flex-col gap-2 text-[15px]">
                    {split.byMethod.map((m, i) => (
                      <li key={m.method} className="flex items-center gap-2">
                        <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} />
                        <span className="min-w-0 flex-1 text-fg">
                          {m.method === 'unknown' ? 'Not set' : paymentMethodName(m.method)}
                          <span className="text-muted"> · {m.count} {m.count === 1 ? 'payment' : 'payments'}</span>
                        </span>
                        <span className="text-fg font-semibold tabular-nums">{money(m.amount)}</span>
                        <span className="w-10 text-right text-muted text-[13px] tabular-nums">
                          {Math.round((m.amount / split.total) * 100)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                  {split.byAccount.length > 1 ? (
                    <>
                      <p className="mt-4 text-muted text-[14px]">Paid from</p>
                      <ul className="mt-1 flex flex-col gap-1.5 text-[15px]">
                        {split.byAccount.slice(0, 4).map((a) => (
                          <li key={a.id}>
                            <Link to={`/transactions?type=expense&acc=${a.id}&${range}`} className="flex justify-between gap-3 py-1">
                              <span className="min-w-0 truncate text-fg">{a.name}</span>
                              <span className="text-fg font-semibold tabular-nums">{money(a.amount)}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                </div>
              </Section>
            ) : null}
          </div>

          <div className="min-w-0 flex flex-col gap-6">
            {report.merchants.length > 0 ? (
              <Section title="Where you spent most" hint="Tap a place to see every payment there.">
                <ul>
                  {report.merchants.map((m) => (
                    <li key={m.key}>
                      <Link
                        to={`/stats/merchant/${encodeURIComponent(m.key)}`}
                        className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-fg text-[16px] font-medium truncate">{m.name}</span>
                          <span className="block text-muted text-[14px]">
                            {m.count} {m.count === 1 ? 'payment' : 'payments'}
                            {report.newMerchants.some((n) => n.key === m.key) ? ' · new this month' : ''}
                          </span>
                        </span>
                        <span className="text-fg text-[16px] font-semibold tabular-nums">{money(m.spent)}</span>
                        <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-subtle">chevron_right</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}

            <Section title="Biggest expenses">
              <ul>
                {report.biggest.map(({ tx, amount }) => (
                  <li key={tx.id}>
                    <Link to={`/transactions/${tx.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2">
                      <span className="min-w-0 flex-1">
                        <span className="block text-fg text-[16px] font-medium truncate">{tx.merchant}</span>
                        <span className="block text-muted text-[14px]">
                          {new Date(tx.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                        </span>
                      </span>
                      <span className="text-fg text-[16px] font-semibold tabular-nums">{money(amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>

            <Section title="Your days">
              <dl className="grid grid-cols-2 gap-3 p-2">
                <div>
                  <dt className="text-muted text-[14px]">A day on average</dt>
                  <dd className="text-fg text-[1.125rem] font-semibold tabular-nums">{money(report.perDay)}</dd>
                </div>
                <div>
                  <dt className="text-muted text-[14px]">Days with no spending</dt>
                  <dd className="text-fg text-[1.125rem] font-semibold tabular-nums">
                    {report.noSpendDays} of {report.days}
                  </dd>
                </div>
                {report.busiestWeekday !== undefined ? (
                  <div className="col-span-2">
                    <dt className="text-muted text-[14px]">You spend most on</dt>
                    <dd className="text-fg text-[1.125rem] font-semibold">{WEEKDAYS[report.busiestWeekday]}</dd>
                  </div>
                ) : null}
              </dl>
            </Section>

            {report.budgets.length > 0 ? (
              <Section title="Budgets">
                <ul className="flex flex-col gap-4 p-2">
                  {report.budgets.map(({ budget, spent, limit }) => (
                    <li key={budget.id}>
                      <span className="flex items-baseline justify-between gap-3 mb-1.5">
                        <span className="text-fg text-[16px] font-medium truncate">{budget.name}</span>
                        <span className={clsx('shrink-0 text-[15px] tabular-nums', spent > limit ? 'text-danger' : 'text-muted')}>
                          {spent > limit ? `${money(spent - limit)} over` : `${money(limit - spent)} left`}
                        </span>
                      </span>
                      <BudgetBar spent={spent} limit={limit} />
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}

            {report.tags.length > 0 ? (
              <Section title="Tags">
                <ul>
                  {report.tags.slice(0, 5).map((t) => (
                    <li key={t.tag}>
                      <Link
                        to={`/transactions?tag=${encodeURIComponent(t.tag)}&${range}`}
                        className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2"
                      >
                        <span className="min-w-0 flex-1 text-fg text-[16px] font-medium truncate">#{t.tag}</span>
                        <span className="text-fg text-[16px] font-semibold tabular-nums">{money(t.spent)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

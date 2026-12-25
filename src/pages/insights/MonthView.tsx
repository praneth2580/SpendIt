import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import BudgetBar from '../../components/BudgetBar';
import { Donut } from '../../components/charts';
import EmptyState from '../../components/EmptyState';
import SmartInsights from '../../components/SmartInsights';
import Card from '../../components/ui/Card';
import { findOverallMonthlyBudget, getDailySpend } from '../../lib/aggregates';
import { getPaymentSplit } from '../../lib/breakdown';
import { SERIES_COLORS } from '../../lib/chartColors';
import { formatCurrency } from '../../lib/format';
import { toDay } from '../../lib/loans';
import { getMonthLabel, getMonthStart } from '../../lib/month';
import { paymentMethodName } from '../../lib/payment';
import { getMonthlyTrend, getMonthReport } from '../../lib/reports';
import { getSalary } from '../../lib/salary';
import { useAppSelector } from '../../store/hooks';

const WEEKDAYS = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
const WEEKDAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const BARS = 6;
const CATEGORIES_SHOWN = 5;
/** Shared by every category past the named ones */
const OTHER_COLOR = SERIES_COLORS[SERIES_COLORS.length - 1]!;

function Section({
  title,
  action,
  padded = false,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  /** Room for charts and figures; lists of rows bring their own */
  padded?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 px-1 mb-2">
        <h2 className="text-h2 font-semibold text-fg">{title}</h2>
        {action}
      </div>
      <Card padding="none" className={padded ? 'p-4' : 'p-2'}>
        {children}
      </Card>
    </section>
  );
}

/** "40% above usual", only when the difference is worth mentioning. */
function versusUsual(now: number, usual: number): { text: string; up: boolean } | null {
  if (usual <= 0) return null;
  const change = (now - usual) / usual;
  if (Math.abs(change) < 0.15) return null;
  return { text: `${Math.round(Math.abs(change) * 100)}% ${change > 0 ? 'above' : 'below'} usual`, up: change > 0 };
}

function Chevron() {
  return (
    <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-subtle">
      chevron_right
    </span>
  );
}

function MonthSwitcher({
  label,
  onPrevious,
  onNext,
}: {
  label: string;
  onPrevious: () => void;
  /** Left out on the latest month */
  onNext?: () => void;
}) {
  const button =
    'flex h-10 w-10 items-center justify-center rounded-full text-fg hover:bg-surface-2 disabled:opacity-30 print:hidden';
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={onPrevious} aria-label="Previous month" className={clsx(button, '-ml-2')}>
        <span aria-hidden="true" className="material-symbols-outlined">chevron_left</span>
      </button>
      <h2 className="min-w-0 flex-1 text-center text-[16px] font-semibold text-fg">{label}</h2>
      <button type="button" onClick={onNext} disabled={!onNext} aria-label="Next month" className={clsx(button, '-mr-2')}>
        <span aria-hidden="true" className="material-symbols-outlined">chevron_right</span>
      </button>
    </div>
  );
}

type MonthViewProps = {
  /** First day of the month shown */
  month: Date;
  onMonthChange: (month: Date) => void;
};

/** One month in plain words and simple pictures: what came in, what went out, where, and when. */
export default function MonthView({ month, onMonthChange }: MonthViewProps) {
  const { transactions, categories, budgets, accounts, settings } = useAppSelector((s) => s.app);
  const [allCategories, setAllCategories] = useState(false);
  const money = (value: number) => formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });
  const monthKey = toDay(month);

  const report = useMemo(
    () => getMonthReport({ transactions, categories, budgets }, new Date(`${monthKey}T00:00:00`)),
    [budgets, categories, monthKey, transactions],
  );
  const salary = useMemo(() => getSalary(transactions, report.start, report.end), [report.end, report.start, transactions]);
  const split = useMemo(
    () => getPaymentSplit(transactions, accounts, report.start, report.end),
    [accounts, report.end, report.start, transactions],
  );
  const daily = useMemo(() => getDailySpend(transactions, report.start), [report.start, transactions]);
  const recent = useMemo(() => getMonthlyTrend(transactions, BARS), [transactions]);

  const tallest = Math.max(1, ...recent.map((m) => m.spent));
  const isLatest = getMonthStart(new Date()).getTime() === report.start.getTime();
  const name = getMonthLabel(report.start, 'name');
  const range = `preset=custom&start=${toDay(report.start)}&end=${toDay(new Date(report.end.getTime() - 86_400_000))}`;
  const empty = report.count === 0 && report.income === 0;
  const compare = versusUsual(report.spent, report.compare.usual);
  const overall = findOverallMonthlyBudget(budgets);
  const overallRow = report.budgets.find((b) => b.budget.id === overall?.id);
  const otherBudgets = report.budgets.filter((b) => b !== overallRow);
  const switcher = (
    <MonthSwitcher
      label={getMonthLabel(report.start)}
      onPrevious={() => onMonthChange(getMonthStart(report.start, -1))}
      onNext={isLatest ? undefined : () => onMonthChange(getMonthStart(report.start, 1))}
    />
  );

  // The biggest categories get a colour each; the rest share one.
  const coloured = report.categories
    .filter((row) => row.spent > 0)
    .map((row, i) => ({ ...row, color: i < CATEGORIES_SHOWN ? SERIES_COLORS[i]! : OTHER_COLOR }));
  const shownCategories = allCategories ? coloured : coloured.slice(0, CATEGORIES_SHOWN);
  const restSpent = coloured.slice(CATEGORIES_SHOWN).reduce((sum, row) => sum + row.spent, 0);

  // A Monday-first calendar of the month, darker on bigger days.
  const lead = (report.start.getDay() + 6) % 7;
  // Scaled to a busy day rather than the busiest, so one rent payment doesn't wash out the rest.
  const spendDays = daily.filter((amount) => amount > 0).sort((a, b) => a - b);
  const busyDay = Math.max(1, spendDays[Math.floor((spendDays.length - 1) * 0.85)] ?? 1);
  const todayIndex = report.current ? report.days - 1 : daily.length - 1;
  const shade = (share: number) => 0.22 + share * 0.78;

  if (empty) {
    return (
      <div className="flex flex-col gap-6">
        {switcher}
        <Card>
          <EmptyState icon="bar_chart" title={`Nothing in ${name}`} description="Pick another month, or add what you spend." />
        </Card>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start print:grid-cols-2">
      <div className="min-w-0 flex flex-col gap-6">
        <Card padding="none" className="p-5">
          {switcher}

          <div className="mt-4 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-muted text-[15px]">{report.current ? 'Spent so far' : 'Spent'}</p>
              <p className="text-[2.5rem] leading-none font-semibold text-fg tabular-nums">{money(report.spent)}</p>
            </div>
            {report.compare.usual > 0 ? (
              <span
                className={clsx(
                  'mb-1 shrink-0 rounded-full px-2.5 py-1 text-[13px] font-semibold',
                  !compare ? 'bg-surface-2 text-fg' : compare.up ? 'bg-danger-muted text-danger' : 'bg-success-muted text-success',
                )}
              >
                {compare ? compare.text : 'About usual'}
              </span>
            ) : null}
          </div>
          {report.current && report.compare.usual > 0 ? (
            <p className="mt-2 text-muted text-[13px]">Against the same days of the last 3 months</p>
          ) : null}

          {report.income > 0 ? (
            <div className="mt-5">
              <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                <span
                  className={report.saved >= 0 ? 'bg-brand' : 'bg-danger'}
                  style={{ width: `${Math.min(100, (report.spent / report.income) * 100)}%` }}
                />
              </div>
              <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-[14px]">
                <span className="text-muted">
                  Of <span className="font-semibold text-fg tabular-nums">{money(report.income)}</span> in
                  {salary.total > 0 ? ` · ${money(salary.total)} salary` : ''}
                </span>
                <span className={clsx('font-semibold tabular-nums', report.saved >= 0 ? 'text-success' : 'text-danger')}>
                  {report.saved >= 0
                    ? `${money(report.saved)} kept${report.savingsRate !== undefined ? ` (${Math.round(report.savingsRate * 100)}%)` : ''}`
                    : `${money(-report.saved)} more than came in`}
                </span>
              </div>
            </div>
          ) : null}

          {overallRow ? (
            <div className="mt-4">
              <div className="mb-1.5 flex justify-between gap-3 text-[14px]">
                <span className="text-muted">Budget {money(overallRow.limit)}</span>
                <span className={clsx('font-semibold tabular-nums', overallRow.spent > overallRow.limit ? 'text-danger' : 'text-fg')}>
                  {overallRow.spent > overallRow.limit
                    ? `${money(overallRow.spent - overallRow.limit)} over`
                    : `${money(overallRow.limit - overallRow.spent)} left`}
                </span>
              </div>
              <BudgetBar spent={overallRow.spent} limit={overallRow.limit} />
            </div>
          ) : null}

          <div className="mt-5 border-t border-border pt-4 print:hidden">
            <p className="mb-2 text-muted text-[13px]">Last {BARS} months</p>
            <div className="grid grid-cols-6 gap-2" role="group" aria-label="Recent months">
              {recent.map((m) => {
                const active = m.start.getTime() === report.start.getTime();
                return (
                  <button
                    key={m.start.getTime()}
                    type="button"
                    aria-pressed={active}
                    aria-label={`${getMonthLabel(m.start)}: ${money(m.spent)} spent`}
                    onClick={() => onMonthChange(m.start)}
                    className="group flex flex-col items-center gap-1"
                  >
                    <span className="flex h-12 w-full items-end justify-center">
                      <span
                        className={clsx('w-full max-w-[1.5rem] rounded', active ? 'bg-brand' : 'bg-brand/25 group-hover:bg-brand/45')}
                        style={{ height: `${Math.max(6, (m.spent / tallest) * 100)}%` }}
                      />
                    </span>
                    <span className={clsx('text-[12px]', active ? 'text-fg font-semibold' : 'text-muted')}>
                      {getMonthLabel(m.start, 'short').slice(0, 3)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        {report.current ? <SmartInsights /> : null}

        <Section title="Where it went">
          {coloured.length === 0 ? (
            <p className="px-2 py-4 text-muted text-[15px]">No spending in a category.</p>
          ) : (
            <>
              <div className="flex justify-center pt-3 pb-2">
                <Donut
                  label={`By category: ${coloured
                    .slice(0, CATEGORIES_SHOWN)
                    .map((row) => `${row.category.name} ${money(row.spent)}`)
                    .join(', ')}`}
                  parts={[
                    ...coloured.slice(0, CATEGORIES_SHOWN).map((row) => ({ value: row.spent, color: row.color })),
                    ...(restSpent > 0 ? [{ value: restSpent, color: OTHER_COLOR }] : []),
                  ]}
                >
                  <span className="text-muted text-[13px]">
                    {coloured.length} {coloured.length === 1 ? 'category' : 'categories'}
                  </span>
                  <span className="text-fg text-[1.25rem] font-semibold tabular-nums">{money(report.spent)}</span>
                </Donut>
              </div>
              <ul>
                {shownCategories.map((row) => {
                  // Half a month against whole months would mislead, so only once it's over.
                  const versus = report.current ? null : versusUsual(row.spent, row.usual);
                  return (
                    <li key={row.category.id}>
                      <Link
                        to={`/stats/category/${encodeURIComponent(row.category.id)}`}
                        className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2"
                      >
                        <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ background: row.color }} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-fg text-[16px] font-medium">{row.category.name}</span>
                          {versus ? (
                            <span className={clsx('block text-[13px]', versus.up ? 'text-danger' : 'text-success')}>
                              {versus.text}
                            </span>
                          ) : null}
                        </span>
                        <span className="text-muted text-[14px] tabular-nums">
                          {Math.round((row.spent / Math.max(1, report.spent)) * 100)}%
                        </span>
                        <span className="min-w-[4.5rem] text-right text-fg text-[16px] font-semibold tabular-nums">
                          {money(row.spent)}
                        </span>
                        <Chevron />
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {coloured.length > CATEGORIES_SHOWN ? (
                <button
                  type="button"
                  onClick={() => setAllCategories((all) => !all)}
                  className="w-full py-2.5 text-brand text-[15px] font-semibold print:hidden"
                >
                  {allCategories ? 'Show fewer' : `Show ${coloured.length - CATEGORIES_SHOWN} more`}
                </button>
              ) : null}
            </>
          )}
        </Section>

        <Section title="Day by day" padded>
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAY_LETTERS.map((letter, i) => (
              <span key={i} aria-hidden="true" className="text-muted text-[12px] font-medium">
                {letter}
              </span>
            ))}
            {Array.from({ length: lead }, (_, i) => (
              <span key={`lead-${i}`} aria-hidden="true" />
            ))}
            {daily.map((amount, i) => {
              const date = new Date(report.start.getFullYear(), report.start.getMonth(), report.start.getDate() + i);
              const day = toDay(date);
              const future = i > todayIndex;
              const share = Math.min(1, amount / busyDay);
              const title = `${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}: ${
                future ? 'still to come' : amount > 0 ? money(amount) : 'nothing spent'
              }`;
              const cell = (
                <span
                  className={clsx(
                    'relative flex aspect-square items-center justify-center overflow-hidden rounded-lg text-[12px] tabular-nums',
                    future ? 'text-subtle' : share > 0.55 ? 'text-brand-fg font-semibold' : 'text-fg',
                    !future && amount <= 0 && 'bg-surface-2',
                    i === todayIndex && report.current && 'ring-2 ring-today',
                  )}
                >
                  {!future && amount > 0 ? (
                    <span aria-hidden="true" className="absolute inset-0 bg-brand" style={{ opacity: shade(share) }} />
                  ) : null}
                  <span className="relative">{date.getDate()}</span>
                </span>
              );
              return future || amount <= 0 ? (
                <span key={day} aria-label={title} title={title}>
                  {cell}
                </span>
              ) : (
                <Link
                  key={day}
                  to={`/transactions?type=expense&preset=custom&start=${day}&end=${day}`}
                  aria-label={title}
                  title={title}
                >
                  {cell}
                </Link>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-end gap-1.5 text-[12px] text-muted" aria-hidden="true">
            Less
            {[0.15, 0.4, 0.7, 1].map((share) => (
              <span key={share} className="h-3 w-3 rounded bg-brand" style={{ opacity: shade(share) }} />
            ))}
            More
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-3">
            <div>
              <dt className="text-muted text-[13px]">A day</dt>
              <dd className="text-fg text-[1.0625rem] font-semibold tabular-nums">{money(report.perDay)}</dd>
            </div>
            <div>
              <dt className="text-muted text-[13px]">No-spend days</dt>
              <dd className="text-fg text-[1.0625rem] font-semibold tabular-nums">
                {report.noSpendDays}
                <span className="text-muted text-[13px] font-normal"> of {report.days}</span>
              </dd>
            </div>
            <div>
              <dt className="text-muted text-[13px]">Spend most</dt>
              <dd className="text-fg text-[1.0625rem] font-semibold">
                {report.busiestWeekday !== undefined ? WEEKDAYS[report.busiestWeekday] : '—'}
              </dd>
            </div>
          </dl>
        </Section>
      </div>

      <div className="min-w-0 flex flex-col gap-6">
        {report.merchants.length > 0 ? (
          <Section title="Top places">
            <ul>
              {report.merchants.map((m) => (
                <li key={m.key}>
                  <Link
                    to={`/stats/merchant/${encodeURIComponent(m.key)}`}
                    className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-muted text-brand text-[15px] font-semibold uppercase"
                    >
                      {m.name.trim().charAt(0)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-fg text-[16px] font-medium">{m.name}</span>
                      <span className="block text-muted text-[13px]">
                        {m.count} {m.count === 1 ? 'payment' : 'payments'}
                        {report.newMerchants.some((n) => n.key === m.key) ? ' · new this month' : ''}
                      </span>
                    </span>
                    <span className="text-fg text-[16px] font-semibold tabular-nums">{money(m.spent)}</span>
                    <Chevron />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {split.total > 0 ? (
          <Section title="How you paid" padded>
            <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
              {split.byMethod.map((m, i) => (
                <span
                  key={m.method}
                  style={{ width: `${(m.amount / split.total) * 100}%`, background: SERIES_COLORS[i % SERIES_COLORS.length] }}
                />
              ))}
            </div>
            <ul className="mt-3 flex flex-col gap-2.5 text-[15px]">
              {split.byMethod.map((m, i) => (
                <li key={m.method} className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }}
                  />
                  <span className="min-w-0 flex-1 text-fg">
                    {m.method === 'unknown' ? 'Not set' : paymentMethodName(m.method)}
                    <span className="text-muted text-[13px]"> · {m.count}</span>
                  </span>
                  <span className="text-muted text-[14px] tabular-nums">{Math.round((m.amount / split.total) * 100)}%</span>
                  <span className="min-w-[4.5rem] text-right text-fg font-semibold tabular-nums">{money(m.amount)}</span>
                </li>
              ))}
            </ul>
            {split.byAccount.length > 1 ? (
              <div className="mt-4 border-t border-border pt-3">
                <p className="mb-1 text-muted text-[13px]">Paid from</p>
                <ul>
                  {split.byAccount.slice(0, 4).map((a) => (
                    <li key={a.id}>
                      <Link
                        to={`/transactions?type=expense&acc=${a.id}&${range}`}
                        className="flex items-center justify-between gap-3 py-1.5 text-[15px]"
                      >
                        <span className="min-w-0 truncate text-fg">{a.name}</span>
                        <span className="text-fg font-semibold tabular-nums">{money(a.amount)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Section>
        ) : null}

        <Section
          title="Biggest expenses"
          action={
            <Link to={`/transactions?type=expense&${range}`} className="py-1 text-brand text-[15px] font-semibold print:hidden">
              See all
            </Link>
          }
        >
          <ul>
            {report.biggest.map(({ tx, amount }) => (
              <li key={tx.id}>
                <Link to={`/transactions/${tx.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-fg text-[16px] font-medium">{tx.merchant}</span>
                    <span className="block text-muted text-[13px]">
                      {new Date(tx.createdAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                    </span>
                  </span>
                  <span className="text-fg text-[16px] font-semibold tabular-nums">{money(amount)}</span>
                  <Chevron />
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        {otherBudgets.length > 0 ? (
          <Section title="Budgets" padded>
            <ul className="flex flex-col gap-4">
              {otherBudgets.map(({ budget, spent, limit }) => (
                <li key={budget.id}>
                  <span className="mb-1.5 flex items-baseline justify-between gap-3">
                    <span className="truncate text-fg text-[16px] font-medium">{budget.name}</span>
                    <span className={clsx('shrink-0 text-[14px] tabular-nums', spent > limit ? 'text-danger' : 'text-muted')}>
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
                    <span className="min-w-0 flex-1 truncate text-fg text-[16px] font-medium">#{t.tag}</span>
                    <span className="text-fg text-[16px] font-semibold tabular-nums">{money(t.spent)}</span>
                    <Chevron />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}
      </div>
    </div>
  );
}

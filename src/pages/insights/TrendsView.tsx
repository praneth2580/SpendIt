import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Change, Legend, LineChart, PairedColumns, StackedColumns } from '../../components/charts';
import { SERIES_COLORS } from '../../lib/chartColors';
import EmptyState from '../../components/EmptyState';
import Card from '../../components/ui/Card';
import { formatCurrency } from '../../lib/format';
import { getPerformance } from '../../lib/investments';
import { getLoanStatus } from '../../lib/loans';
import { getMonthLabel } from '../../lib/month';
import { getMonthlyTrend, getNetWorthHistory, getSpendingPattern, PARTS_OF_DAY } from '../../lib/reports';
import { useAppSelector } from '../../store/hooks';

const RANGES = [6, 12] as const;
const TOP_CATEGORIES = 5;
const PATTERN_DAYS = 90;
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const IN_COLOR = 'var(--success)';
const OUT_COLOR = SERIES_COLORS[1]!;

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-h2 font-semibold text-fg px-1 mb-2">{title}</h2>
      <Card className="flex flex-col gap-4">{children}</Card>
    </section>
  );
}

/** Months side by side: money in and out, categories, net worth, and when money is spent. */
export default function TrendsView() {
  const { transactions, categories, accounts, settings, investments, loans } = useAppSelector((state) => state.app);
  const user = useAppSelector((state) => state.app.user);
  const [months, setMonths] = useState<(typeof RANGES)[number]>(6);
  const money = (value: number) => formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });

  const trend = useMemo(() => getMonthlyTrend(transactions, months), [months, transactions]);
  const invested = useMemo(() => getPerformance(investments), [investments]);
  const owed = useMemo(() => loans.reduce((sum, loan) => sum + getLoanStatus(loan).outstanding, 0), [loans]);
  const netWorth = useMemo(() => getNetWorthHistory(accounts, transactions, months), [accounts, months, transactions]);
  const pattern = useMemo(() => getSpendingPattern(transactions, PATTERN_DAYS), [transactions]);
  const labels = trend.map((m) => getMonthLabel(m.start, 'short'));

  // The biggest categories over the whole range get a colour each; the rest are put together.
  const top = useMemo(() => {
    const totals = new Map<string, number>();
    for (const m of trend) for (const [id, value] of m.byCategory) totals.set(id, (totals.get(id) ?? 0) + value);
    return categories
      .filter((c) => (totals.get(c.id) ?? 0) > 0)
      .sort((a, b) => (totals.get(b.id) ?? 0) - (totals.get(a.id) ?? 0))
      .map((category, i) => ({ category, total: totals.get(category.id) ?? 0, color: SERIES_COLORS[Math.min(i, TOP_CATEGORIES)]! }));
  }, [categories, trend]);
  const shown = top.slice(0, TOP_CATEGORIES);
  const hasOther = top.length > TOP_CATEGORIES;

  const totalIn = trend.reduce((sum, m) => sum + m.income, 0);
  const totalOut = trend.reduce((sum, m) => sum + m.spent, 0);
  const half = Math.floor(trend.length / 2);
  const recent = trend.slice(half);
  const earlier = trend.slice(0, half);
  const average = (list: typeof trend, id: string) =>
    list.reduce((sum, m) => sum + (m.byCategory.get(id) ?? 0), 0) / Math.max(1, list.length);
  const firstWorth = netWorth.find((p) => p.value !== 0)?.value ?? netWorth[0]?.value ?? 0;
  const lastWorth = netWorth.at(-1)?.value ?? 0;
  const busiestDay = pattern.weekdays.indexOf(Math.max(...pattern.weekdays));
  const largestPart = Math.max(1, ...pattern.partsOfDay);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-2" role="group" aria-label="Months shown">
        {RANGES.map((range) => (
          <button
            key={range}
            type="button"
            aria-pressed={months === range}
            onClick={() => setMonths(range)}
            className={clsx(
              'h-10 rounded-xl px-3.5 text-[15px] transition-colors',
              months === range ? 'bg-brand text-brand-fg font-semibold' : 'text-muted font-medium hover:bg-surface',
            )}
          >
            {range} months
          </button>
        ))}
      </div>

      {totalIn === 0 && totalOut === 0 ? (
        <Card>
          <EmptyState icon="monitoring" title="Not enough yet" description="Trends appear once you’ve added a few weeks of spending." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start">
          <ChartCard title="Money in and out">
            <PairedColumns
              colors={[IN_COLOR, OUT_COLOR]}
              columns={trend.map((m, i) => ({
                label: labels[i]!,
                title: `${getMonthLabel(m.start)}: ${money(m.income)} in, ${money(m.spent)} out`,
                values: [m.income, m.spent],
              }))}
            />
            <Legend items={[{ label: 'Money in', color: IN_COLOR }, { label: 'Spent', color: OUT_COLOR }]} />
            <p className="text-[15px] text-fg">
              {totalIn >= totalOut
                ? `You kept ${money(totalIn - totalOut)} over ${months} months, ${Math.round(((totalIn - totalOut) / Math.max(1, totalIn)) * 100)}% of what came in.`
                : `You spent ${money(totalOut - totalIn)} more than came in over ${months} months.`}
            </p>
          </ChartCard>

          <ChartCard title="Spending by category">
            <StackedColumns
              columns={trend.map((m, i) => ({
                label: labels[i]!,
                title: `${getMonthLabel(m.start)}: ${money(m.spent)}`,
                highlight: i === trend.length - 1,
                parts: [
                  ...shown.map((t) => ({ value: m.byCategory.get(t.category.id) ?? 0, color: t.color })),
                  {
                    value: top.slice(TOP_CATEGORIES).reduce((sum, t) => sum + (m.byCategory.get(t.category.id) ?? 0), 0),
                    color: SERIES_COLORS[TOP_CATEGORIES]!,
                  },
                ],
              }))}
            />
            <Legend
              items={[
                ...shown.map((t) => ({ label: t.category.name, color: t.color })),
                ...(hasOther ? [{ label: 'Everything else', color: SERIES_COLORS[TOP_CATEGORIES]! }] : []),
              ]}
            />
            {half > 0 ? (
              <ul className="flex flex-col gap-2 border-t border-border pt-3">
                {shown.map((t) => (
                  <li key={t.category.id} className="flex items-baseline justify-between gap-3 text-[15px]">
                    <span className="min-w-0 truncate text-fg">{t.category.name}</span>
                    <span className="shrink-0 text-muted tabular-nums">
                      {money(average(recent, t.category.id))} a month{' '}
                      <Change now={average(recent, t.category.id)} before={average(earlier, t.category.id)} />
                    </span>
                  </li>
                ))}
                <li className="text-muted text-[13px]">
                  Average of the last {recent.length} months, against the {earlier.length} before.
                </li>
              </ul>
            ) : null}
          </ChartCard>

          {investments.length > 0 || loans.length > 0 ? (
            <ChartCard title="Everything you own">
              <dl className="flex flex-col gap-2 text-[15px]">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Bank accounts and cash</dt>
                  <dd className="text-fg font-medium tabular-nums">{money(user.totalNetWorth)}</dd>
                </div>
                {investments.length > 0 ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Investments</dt>
                    <dd className="text-fg font-medium tabular-nums">{money(invested.value)}</dd>
                  </div>
                ) : null}
                {loans.length > 0 ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Loans still owed</dt>
                    <dd className="text-danger font-medium tabular-nums">−{money(owed)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-3 border-t border-border pt-2">
                  <dt className="text-fg font-semibold">Net worth</dt>
                  <dd className="text-fg text-[1.25rem] font-semibold tabular-nums">
                    {money(user.totalNetWorth + invested.value - owed)}
                  </dd>
                </div>
              </dl>
            </ChartCard>
          ) : null}

          {accounts.length > 0 ? (
            <ChartCard title="Money in your accounts">
              <div>
                <p className="text-[1.75rem] leading-tight font-semibold text-fg tabular-nums">{money(lastWorth)}</p>
                <p className="text-muted text-[15px]">
                  <Change now={lastWorth} before={firstWorth} goodWhenDown={false} /> since{' '}
                  {getMonthLabel(netWorth[0]!.start, 'name')}
                </p>
              </div>
              <LineChart
                values={netWorth.map((p) => p.value)}
                labels={labels}
                title={`Net worth over ${months} months, from ${money(netWorth[0]!.value)} to ${money(lastWorth)}`}
              />
              <p className="text-muted text-[13px]">The total of your accounts at the end of each month.</p>
            </ChartCard>
          ) : null}

          {pattern.total > 0 ? (
            <ChartCard title="When you spend">
              <div>
                <p className="text-muted text-[14px] mb-2">Average a day, last {PATTERN_DAYS} days</p>
                <StackedColumns
                  height="h-28"
                  columns={pattern.weekdays.map((value, i) => ({
                    label: WEEKDAYS[i]!,
                    title: `${WEEKDAY_NAMES[i]}: ${money(value)} a day`,
                    highlight: i === busiestDay,
                    parts: [{ value, color: i === busiestDay ? 'var(--brand)' : 'color-mix(in srgb, var(--brand) 40%, transparent)' }],
                  }))}
                />
              </div>
              <ul className="flex flex-col gap-2.5 border-t border-border pt-3">
                {PARTS_OF_DAY.map((part, i) => (
                  <li key={part.label} className="flex items-center gap-3 text-[15px]">
                    <span className="w-20 shrink-0 text-fg">{part.label}</span>
                    <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                      <span className="block h-full rounded-full bg-brand" style={{ width: `${(pattern.partsOfDay[i]! / largestPart) * 100}%` }} />
                    </span>
                    <span className="w-12 shrink-0 text-right text-muted tabular-nums">
                      {Math.round((pattern.partsOfDay[i]! / pattern.total) * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-[15px] text-fg">You spend most on {WEEKDAY_NAMES[busiestDay]}s.</p>
              <p className="text-muted text-[13px]">Recurring payments are left out, since their time isn’t when you chose to spend.</p>
            </ChartCard>
          ) : null}
        </div>
      )}
    </div>
  );
}

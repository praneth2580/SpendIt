import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Card from '../components/ui/Card';
import {
  computeMonthlyIncome,
  getDailySpend,
  sumDays,
  syncCategorySpent,
} from '../lib/aggregates';
import { dayOfMonth, getMonthEnd, getMonthLabel, getMonthStart } from '../lib/month';
import { formatCurrency } from '../lib/format';
import { summarizeTags } from '../lib/tags';
import { toDay } from '../lib/loans';
import SmartInsights from '../components/SmartInsights';
import { useAppSelector } from '../store/hooks';

const MONTHS_SHOWN = 6;
const TAGS_SHOWN = 8;

const ymd = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export default function StatsInsights() {
  const { categories, transactions, settings } = useAppSelector((state) => state.app);
  /** 0 = this month, 1 = last month … */
  const [monthsAgo, setMonthsAgo] = useState(0);
  const money = (value: number) =>
    formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });

  const now = new Date();
  const monthAt = (ago: number) => getMonthStart(now, -ago);
  const month = monthAt(monthsAgo);
  const startsOnFirst = month.getDate() === 1;
  const name = (date: Date) => getMonthLabel(date, 'name');
  const tags = useMemo(() => summarizeTags(transactions), [transactions]);
  // Early in the year, last year's review is the one worth reading.
  const yearForReview = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();

  // One spare month so the oldest bar still has something to compare with.
  const history = useMemo(() => {
    const base = new Date();
    return Array.from({ length: MONTHS_SHOWN + 1 }, (_, ago) =>
      getDailySpend(transactions, getMonthStart(base, -ago)),
    );
  }, [transactions]);
  const totals = history.map((days) => sumDays(days));
  const tallest = Math.max(...totals.slice(0, MONTHS_SHOWN), 1);

  const spent = totals[monthsAgo]!;
  const income = computeMonthlyIncome(transactions, month);
  const saved = income - spent;

  // Compare a running month with the same days of the month before.
  const through = monthsAgo === 0 ? dayOfMonth(now) : 31;
  const before = sumDays(history[monthsAgo + 1]!, through);
  const difference = sumDays(history[monthsAgo]!, through) - before;
  const comparison =
    before <= 0
      ? null
      : `${money(Math.abs(difference))} ${difference >= 0 ? 'more' : 'less'} than ${name(monthAt(monthsAgo + 1))}${
          monthsAgo === 0 ? ' at this point' : ''
        }`;

  const byCategory = syncCategorySpent(categories, transactions, month)
    .filter((c) => c.spent > 0)
    .sort((a, b) => b.spent - a.spent);
  const largest = byCategory[0]?.spent ?? 1;
  const lastDay = getMonthEnd(month);
  lastDay.setDate(lastDay.getDate() - 1);
  const range = `preset=custom&start=${ymd(month)}&end=${ymd(lastDay)}`;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Insights" />

      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Reports">
        {[
          { to: `/reports?month=${toDay(month)}`, icon: 'summarize', label: 'Report' },
          { to: '/trends', icon: 'monitoring', label: 'Trends' },
          {
            to: `/reports/year/${yearForReview}`,
            icon: 'celebration',
            label: `${yearForReview} in review`,
          },
        ].map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className="flex min-h-[4.5rem] flex-col items-center justify-center gap-1 rounded-2xl bg-surface px-2 text-center text-[14px] font-medium text-fg hover:bg-surface-2"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[24px] text-brand">{link.icon}</span>
            {link.label}
          </Link>
        ))}
      </div>

      {monthsAgo === 0 ? <SmartInsights /> : null}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start">
        <Card padding="none" className="p-5">
          <h2 className="text-muted text-[16px]">
            {startsOnFirst ? 'Spent in' : 'Spent,'} {name(month)}
            {month.getFullYear() !== now.getFullYear() ? ` ${month.getFullYear()}` : ''}
          </h2>
          <p className="text-[2.5rem] leading-tight font-semibold text-fg tabular-nums">
            {money(spent)}
          </p>
          {comparison ? <p className="text-muted text-[15px]">{comparison}</p> : null}

          <div className="mt-6 grid grid-cols-6 gap-2" role="group" aria-label="Choose a month">
            {Array.from({ length: MONTHS_SHOWN }, (_, i) => MONTHS_SHOWN - 1 - i).map((ago) => {
              const active = ago === monthsAgo;
              const date = monthAt(ago);
              return (
                <button
                  key={ago}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${name(date)} ${date.getFullYear()}, ${money(totals[ago]!)} spent`}
                  title={money(totals[ago]!)}
                  onClick={() => setMonthsAgo(ago)}
                  className="group flex flex-col items-center gap-2 rounded-lg"
                >
                  <span className="flex h-28 w-full items-end justify-center border-b border-border-strong">
                    <span
                      className={clsx(
                        'w-6 rounded-t transition-colors',
                        active ? 'bg-brand' : 'bg-brand/30 group-hover:bg-brand/50',
                      )}
                      style={{ height: `${(totals[ago]! / tallest) * 100}%` }}
                    />
                  </span>
                  <span
                    className={clsx(
                      'text-[14px]',
                      active ? 'text-fg font-semibold' : 'text-muted font-medium',
                    )}
                  >
                    {getMonthLabel(date, 'short')}
                  </span>
                </button>
              );
            })}
          </div>

          <dl className="mt-5 pt-4 border-t border-border grid grid-cols-2 gap-4">
            <div>
              <dt className="text-muted text-[15px]">Money in</dt>
              <dd className="text-fg text-[1.25rem] font-semibold tabular-nums">{money(income)}</dd>
            </div>
            <div>
              <dt className="text-muted text-[15px]">{saved >= 0 ? 'Kept' : 'Overspent'}</dt>
              <dd
                className={clsx(
                  'text-[1.25rem] font-semibold tabular-nums',
                  saved >= 0 ? 'text-success' : 'text-danger',
                )}
              >
                {money(Math.abs(saved))}
              </dd>
            </div>
          </dl>
        </Card>

        <section>
          <h2 className="text-h2 font-semibold text-fg px-1 mb-2">Where it went</h2>
          <Card padding="none" className="p-2">
            {byCategory.length === 0 ? (
              <EmptyState
                icon="bar_chart"
                title={startsOnFirst ? `No spending in ${name(month)}` : 'No spending in this month'}
                description="Pick another month or add an expense."
              />
            ) : (
              <ul>
                {byCategory.map((category) => (
                  <li key={category.id}>
                    <Link
                      to={`/transactions?type=expense&cat=${category.id}&${range}`}
                      className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-surface-2"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-muted">
                        {category.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3 text-[16px]">
                          <span className="text-fg font-medium truncate">{category.name}</span>
                          <span className="shrink-0 text-fg font-semibold tabular-nums">
                            {money(category.spent)}
                          </span>
                        </span>
                        <span className="mt-1.5 flex items-center gap-3">
                          <span aria-hidden="true" className="flex-1">
                            <span
                              className="block h-2 rounded-r bg-brand"
                              style={{ width: `${(category.spent / largest) * 100}%` }}
                            />
                          </span>
                          <span className="w-9 text-right text-muted text-[14px] tabular-nums">
                            {Math.round((category.spent / spent) * 100)}%
                          </span>
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        {tags.length > 0 ? (
          <section>
            <h2 className="text-h2 font-semibold text-fg px-1 mb-2">Tags</h2>
            <Card padding="none" className="p-2">
              <ul>
                {tags.slice(0, TAGS_SHOWN).map((summary) => (
                  <li key={summary.tag}>
                    <Link
                      to={`/transactions?tag=${encodeURIComponent(summary.tag)}`}
                      className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-surface-2"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-muted">
                        sell
                      </span>
                      <span className="min-w-0 flex-1 text-[16px] text-fg font-medium truncate">
                        #{summary.tag}
                      </span>
                      <span className="text-muted text-[14px]">
                        {summary.count} {summary.count === 1 ? 'entry' : 'entries'}
                      </span>
                      <span className="w-24 text-right text-[16px] text-fg font-semibold tabular-nums">
                        {money(summary.spent)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
            <p className="text-muted text-[14px] px-1 mt-2">
              All time, so a trip counts in full even if it crossed months.
            </p>
          </section>
        ) : null}
      </div>
    </div>
  );
}

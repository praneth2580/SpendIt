import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { StackedColumns } from '../components/charts';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Card from '../components/ui/Card';
import { categoryBreakdown, merchantBreakdown } from '../lib/breakdown';
import { formatCurrency } from '../lib/format';
import { getMonthLabel } from '../lib/month';
import { useAppSelector } from '../store/hooks';

const dayMonth = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** A year of one category or one merchant: /stats/category/:id or /stats/merchant/:key. */
export default function Breakdown({ by }: { by: 'category' | 'merchant' }) {
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id ?? '');
  const { transactions, categories, settings } = useAppSelector((s) => s.app);
  const money = (value: number) => formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });
  const category = by === 'category' ? categories.find((c) => c.id === id) : undefined;

  const data = useMemo(
    () =>
      by === 'category'
        ? categoryBreakdown({ transactions, categories }, id)
        : merchantBreakdown({ transactions, categories }, id),
    [by, categories, id, transactions],
  );
  const title =
    by === 'category'
      ? (category?.name ?? 'Category')
      : (data.recent[0]?.tx.merchant.trim() ?? id);
  const monthsWithSpending = data.months.filter((m) => m.spent > 0).length;
  const seeAll =
    by === 'category' ? `/transactions?type=expense&cat=${encodeURIComponent(id)}` : `/transactions?q=${encodeURIComponent(title)}`;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title} back={{ to: '/stats', label: 'Back to insights' }} />

      {data.count === 0 ? (
        <Card>
          <EmptyState icon="query_stats" title="Nothing in the last year" description="There’s no spending here in the last 12 months." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start">
          <div className="min-w-0 flex flex-col gap-6">
            <Card padding="none" className="p-5">
              <p className="text-muted text-[16px]">This month so far</p>
              <p className="text-[2.25rem] leading-tight font-semibold text-fg tabular-nums">{money(data.thisMonth)}</p>
              {data.usual > 0 ? (
                <p className="text-muted text-[15px]">Usually {money(data.usual)} a whole month</p>
              ) : null}
              <div className="mt-6">
                <StackedColumns
                  height="h-32"
                  columns={data.months.map((m, i) => ({
                    label: getMonthLabel(m.start, 'short').slice(0, 3),
                    title: `${getMonthLabel(m.start)}: ${money(m.spent)}`,
                    highlight: i === data.months.length - 1,
                    parts: [
                      {
                        value: m.spent,
                        color: i === data.months.length - 1 ? 'var(--brand)' : 'color-mix(in srgb, var(--brand) 40%, transparent)',
                      },
                    ],
                  }))}
                />
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'A month on average', value: money(data.total / Math.max(1, monthsWithSpending)) },
                { label: 'Payments this year', value: String(data.count) },
                { label: 'Average payment', value: money(data.averagePayment) },
                { label: 'Last paid', value: data.last ? dayMonth(data.last.createdAt) : '—' },
              ].map((fact) => (
                <Card key={fact.label}>
                  <p className="text-muted text-[14px]">{fact.label}</p>
                  <p className="text-fg text-[1.25rem] leading-tight font-semibold tabular-nums">{fact.value}</p>
                </Card>
              ))}
            </div>
          </div>

          <div className="min-w-0 flex flex-col gap-6">
            {data.related.length > 0 ? (
              <section>
                <h2 className="text-h2 font-semibold text-fg px-1 mb-2">
                  {by === 'category' ? 'Where it went' : 'Put under'}
                </h2>
                <Card padding="none" className="p-2">
                  <ul>
                    {data.related.map((r) => (
                      <li key={r.key}>
                        <Link
                          to={by === 'category' ? `/stats/merchant/${encodeURIComponent(r.key)}` : `/stats/category/${encodeURIComponent(r.key)}`}
                          className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-surface-2"
                        >
                          <span className="min-w-0 flex-1 text-fg text-[16px] font-medium truncate">{r.name}</span>
                          <span className="text-fg text-[16px] font-semibold tabular-nums">{money(r.amount)}</span>
                          <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-subtle">chevron_right</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <p className="px-2 pb-2 text-muted text-[13px]">Over the last 12 months.</p>
                </Card>
              </section>
            ) : null}

            <section>
              <div className="flex items-baseline justify-between gap-3 px-1 mb-2">
                <h2 className="text-h2 font-semibold text-fg">Latest payments</h2>
                <Link to={seeAll} className="text-brand text-[15px] font-semibold py-1">
                  See all
                </Link>
              </div>
              <Card padding="none" className="p-2">
                <ul>
                  {data.recent.map(({ tx, amount }) => (
                    <li key={tx.id}>
                      <Link to={`/transactions/${tx.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2">
                        <span className="min-w-0 flex-1">
                          <span className="block text-fg text-[16px] font-medium truncate">{tx.merchant}</span>
                          <span className="block text-muted text-[14px]">{dayMonth(tx.createdAt)}</span>
                        </span>
                        <span className="text-fg text-[16px] font-semibold tabular-nums">{money(amount)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

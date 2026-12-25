import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Change, StackedColumns } from '../components/charts';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { formatCurrency } from '../lib/format';
import { printPage } from '../lib/print';
import { getYearReview, getYearsWithData } from '../lib/reports';
import { useAppSelector } from '../store/hooks';

const MONTH_NAMES = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString('en-GB', { month: 'long' }),
);

function Fact({ label, value, detail }: { label: string; value: React.ReactNode; detail?: React.ReactNode }) {
  return (
    <Card>
      <p className="text-muted text-[14px]">{label}</p>
      <p className="text-fg text-[1.375rem] leading-tight font-semibold tabular-nums">{value}</p>
      {detail ? <p className="text-muted text-[14px] mt-0.5 truncate">{detail}</p> : null}
    </Card>
  );
}

export default function YearReview() {
  const navigate = useNavigate();
  const params = useParams<{ year: string }>();
  const { transactions, categories, settings } = useAppSelector((state) => state.app);
  const [printing, setPrinting] = useState(false);
  const thisYear = new Date().getFullYear();
  const year = Number(params.year) || thisYear;
  const review = useMemo(() => getYearReview({ transactions, categories }, year), [categories, transactions, year]);
  const years = useMemo(() => getYearsWithData(transactions), [transactions]);
  const money = (value: number) => formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });
  const ongoing = year === thisYear;
  const empty = review.count === 0 && review.income === 0;

  const savePdf = async () => {
    setPrinting(true);
    try {
      await printPage(`SpendIt ${year} in review`);
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="print:hidden">
        <PageHeader
          title={`${year} in review`}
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
        <p className="text-muted text-[14px]">SpendIt</p>
        <h1 className="page-title">{year} in review</h1>
      </div>

      {years.length > 1 ? (
        <div className="flex flex-wrap gap-2 print:hidden" role="group" aria-label="Year">
          {years.map((y) => (
            <Button key={y} size="sm" variant={y === year ? 'primary' : 'secondary'} onClick={() => navigate(`/reports/year/${y}`, { replace: true })}>
              {y}
            </Button>
          ))}
        </div>
      ) : null}

      {empty ? (
        <Card>
          <EmptyState icon="celebration" title={`Nothing in ${year}`} description="Pick another year, or come back once you’ve added some spending." />
        </Card>
      ) : (
        <>
          <Card padding="none" className="p-5">
            <p className="text-muted text-[16px]">{ongoing ? `Spent in ${year} so far` : `Spent in ${year}`}</p>
            <p className="text-[2.5rem] leading-tight font-semibold text-fg tabular-nums">{money(review.spent)}</p>
            <p className="text-muted text-[15px]">
              {money(review.income)} came in, so you {review.saved >= 0 ? 'kept' : 'overspent by'}{' '}
              <span className={review.saved >= 0 ? 'text-success font-semibold' : 'text-danger font-semibold'}>
                {money(Math.abs(review.saved))}
              </span>
              .
            </p>
            <div className="mt-6">
              <StackedColumns
                height="h-32"
                columns={review.months.map((value, i) => ({
                  label: MONTH_NAMES[i]!.slice(0, 1),
                  title: `${MONTH_NAMES[i]}: ${money(value)}`,
                  highlight: i === review.topMonth,
                  parts: [
                    {
                      value,
                      color: i === review.topMonth ? 'var(--brand)' : 'color-mix(in srgb, var(--brand) 40%, transparent)',
                    },
                  ],
                }))}
              />
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Fact label="A month on average" value={money(review.spent / review.monthsCounted)} />
            {review.topMonth !== undefined ? (
              <Fact label="Most expensive month" value={MONTH_NAMES[review.topMonth]} detail={money(review.months[review.topMonth]!)} />
            ) : null}
            <Fact label="Days without spending" value={review.noSpendDays} detail={`of ${review.days}`} />
            <Fact label="Expenses" value={review.count} />
          </div>

          {review.biggest ? (
            <Link to={`/transactions/${review.biggest.tx.id}`} className="block rounded-2xl hover:opacity-90">
              <Card>
                <p className="text-muted text-[14px]">Biggest single expense</p>
                <p className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-fg text-[16px] font-semibold">{review.biggest.tx.merchant}</span>
                  <span className="shrink-0 text-fg text-[1.25rem] font-semibold tabular-nums">{money(review.biggest.amount)}</span>
                </p>
                <p className="text-muted text-[14px]">
                  {new Date(review.biggest.tx.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}
                </p>
              </Card>
            </Link>
          ) : null}

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start print:grid-cols-2">
            <section>
              <h2 className="text-h2 font-semibold text-fg px-1 mb-2">Top categories</h2>
              <Card padding="none" className="p-2">
                <ul>
                  {review.categories.map((row) => (
                    <li key={row.category.id} className="flex items-center gap-3 px-2 py-2.5">
                      <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-muted">{row.category.icon}</span>
                      <span className="min-w-0 flex-1 text-fg text-[16px] font-medium truncate">{row.category.name}</span>
                      {review.previousMonths > 0 ? (
                        <span className="text-[13px]">
                          <Change
                            now={row.spent / review.monthsCounted}
                            before={row.previous / review.previousMonths}
                          />
                        </span>
                      ) : null}
                      <span className="w-24 text-right text-fg text-[16px] font-semibold tabular-nums">{money(row.spent)}</span>
                    </li>
                  ))}
                </ul>
                {review.previousMonths > 0 ? (
                  <p className="px-2 pb-2 text-muted text-[13px]">
                    Monthly average against {year - 1}
                    {review.previousMonths < 12
                      ? `, which has ${review.previousMonths} ${review.previousMonths === 1 ? 'month' : 'months'} of entries`
                      : ''}
                    .
                  </p>
                ) : null}
              </Card>
            </section>

            <section>
              <h2 className="text-h2 font-semibold text-fg px-1 mb-2">Where you spent most</h2>
              <Card padding="none" className="p-2">
                {review.merchants.length === 0 ? (
                  <p className="px-2 py-4 text-muted text-[15px]">Name your expenses to see where the money went.</p>
                ) : (
                  <ul>
                    {review.merchants.map((m) => (
                      <li key={m.key} className="flex items-center gap-3 px-2 py-2.5">
                        <span className="min-w-0 flex-1">
                          <span className="block text-fg text-[16px] font-medium truncate">{m.name}</span>
                          <span className="block text-muted text-[14px]">
                            {m.count} {m.count === 1 ? 'payment' : 'payments'}
                          </span>
                        </span>
                        <span className="text-fg text-[16px] font-semibold tabular-nums">{money(m.spent)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </section>

            {review.tags.length > 0 ? (
              <section>
                <h2 className="text-h2 font-semibold text-fg px-1 mb-2">Tags</h2>
                <Card padding="none" className="p-2">
                  <ul>
                    {review.tags.map((t) => (
                      <li key={t.tag} className="flex items-center gap-3 px-2 py-2.5">
                        <span className="min-w-0 flex-1 text-fg text-[16px] font-medium truncate">#{t.tag}</span>
                        <span className="text-fg text-[16px] font-semibold tabular-nums">{money(t.spent)}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              </section>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

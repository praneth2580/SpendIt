import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import PageHeader from '../components/PageHeader';
import Button from '../components/ui/Button';
import { parseDay, toDay } from '../lib/loans';
import { getMonthLabel, getMonthStart } from '../lib/month';
import { printPage } from '../lib/print';
import MonthView from './insights/MonthView';
import TrendsView from './insights/TrendsView';
import YearView from './insights/YearView';

type View = 'month' | 'trends' | 'year';

const VIEWS: { id: View; label: string }[] = [
  { id: 'month', label: 'Month' },
  { id: 'trends', label: 'Trends' },
  { id: 'year', label: 'Year' },
];

/** The month in the address, or this one. */
function monthFrom(asked: string | null): Date {
  return getMonthStart(asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? parseDay(asked) : new Date());
}

/** Early in the year, last year's review is the one worth reading. */
function defaultYear(): number {
  const now = new Date();
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

/** One place for reports: a month in plain words, trends across months, and the year. */
export default function StatsInsights() {
  const [params, setParams] = useSearchParams();
  const [printing, setPrinting] = useState(false);
  const asked = params.get('view');
  const view: View = asked === 'trends' || asked === 'year' ? asked : 'month';
  const month = monthFrom(params.get('month'));
  const year = Number(params.get('year')) || defaultYear();

  const go = (change: Record<string, string>) =>
    setParams({ ...Object.fromEntries(params.entries()), ...change }, { replace: true });

  const pdfName = view === 'year' ? `SpendIt ${year} in review` : `SpendIt report ${getMonthLabel(month)}`;
  const savePdf = async () => {
    setPrinting(true);
    try {
      await printPage(pdfName);
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="print:hidden">
        <PageHeader
          title="Insights"
          actions={
            view !== 'trends' ? (
              <Button size="sm" variant="secondary" disabled={printing} onClick={() => void savePdf()}>
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">picture_as_pdf</span>
                Save PDF
              </Button>
            ) : null
          }
        />
      </div>
      <div className="hidden print:block">
        <p className="text-muted text-[14px]">SpendIt</p>
        <h1 className="page-title">{view === 'year' ? `${year} in review` : getMonthLabel(month)}</h1>
      </div>

      <div className="flex p-1 rounded-xl bg-surface print:hidden" role="tablist" aria-label="Report">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={view === v.id}
            onClick={() => go({ view: v.id })}
            className={clsx(
              'flex-1 h-10 rounded-lg text-[15px] font-semibold transition-colors',
              view === v.id ? 'bg-brand-muted text-brand' : 'text-muted',
            )}
          >
            {v.label}
          </button>
        ))}
      </div>

      {view === 'month' ? (
        <MonthView month={month} onMonthChange={(next) => go({ month: toDay(next) })} />
      ) : view === 'trends' ? (
        <TrendsView />
      ) : (
        <YearView year={year} onYearChange={(next) => go({ year: String(next) })} />
      )}

      <p className="hidden print:block text-muted text-[12px]">
        Made by SpendIt on {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.
        Spending is after refunds.
      </p>
    </div>
  );
}

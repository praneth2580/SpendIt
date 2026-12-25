import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { formatCurrency } from '../lib/format';
import { findCategorySurges, findUnusualSpends, getForecast, unusualKey } from '../lib/insights';
import { dayOfMonth, getMonthEnd, getMonthStart } from '../lib/month';
import { getMonthPlan } from '../lib/monthPlan';
import { toDay } from '../lib/loans';
import { updateSettings } from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import Card from './ui/Card';

/** A forecast means little in the first days of a month without earlier months to go on. */
const MIN_DAYS_WITHOUT_HISTORY = 5;

function Item({
  icon,
  tone = 'muted',
  to,
  children,
  onDismiss,
}: {
  icon: string;
  tone?: 'muted' | 'danger' | 'success';
  to?: string;
  children: React.ReactNode;
  onDismiss?: () => void;
}) {
  const body = (
    <>
      <span
        aria-hidden="true"
        className={clsx(
          'material-symbols-outlined mt-0.5 text-[22px]',
          tone === 'danger' ? 'text-danger' : tone === 'success' ? 'text-success' : 'text-muted',
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-[15px] text-fg">{children}</span>
    </>
  );
  return (
    <li className="flex items-start gap-1">
      {to ? (
        <Link to={to} className="flex min-w-0 flex-1 items-start gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2">
          {body}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-start gap-3 px-2 py-2.5">{body}</div>
      )}
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Hide this"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-2"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[20px]">close</span>
        </button>
      ) : null}
    </li>
  );
}

/** Things worth knowing about this month: where it is heading, and what stands out. */
export default function SmartInsights({ compact = false }: { compact?: boolean }) {
  const dispatch = useAppDispatch();
  const app = useAppSelector((state) => state.app);
  const { transactions, categories, recurringRules, settings, budgets, user } = app;
  const money = (value: number) => formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });

  const { forecast, surges, unusual, limit } = useMemo(() => {
    const now = new Date();
    return {
      forecast: getForecast({ transactions, recurringRules, settings }, now),
      surges: findCategorySurges(transactions, categories, now),
      unusual: findUnusualSpends(transactions, categories, now, settings.hiddenSuggestions),
      limit: getMonthPlan({ transactions, budgets, recurringRules, settings, user }, now).limit,
    };
  }, [budgets, categories, recurringRules, settings, transactions, user]);

  const now = new Date();
  const showForecast =
    forecast.total > 0 && forecast.daysLeft > 0 && (forecast.basedOnHistory || dayOfMonth(now) >= MIN_DAYS_WITHOUT_HISTORY);
  const monthStart = getMonthStart(now);
  const lastDay = getMonthEnd(now);
  lastDay.setDate(lastDay.getDate() - 1);
  const range = `preset=custom&start=${toDay(monthStart)}&end=${toDay(lastDay)}`;

  const hide = (key: string) =>
    void dispatch(updateSettings({ hiddenSuggestions: [...(settings.hiddenSuggestions ?? []), key] }));

  const items: React.ReactNode[] = [];
  if (showForecast) {
    const over = limit > 0 ? forecast.total - limit : 0;
    items.push(
      <Item key="forecast" icon="trending_up" tone={limit > 0 ? (over > 0 ? 'danger' : 'success') : 'muted'}>
        At this pace you’ll spend about <strong className="font-semibold">{money(forecast.total)}</strong> this month
        {limit > 0 ? (over > 0 ? `, ${money(over)} over your budget.` : `, ${money(-over)} under your budget.`) : '.'}
        {compact ? null : (
          <span className="block text-muted text-[14px]">
            {money(forecast.spent)} spent{forecast.bills > 0 ? `, ${money(forecast.bills)} in bills still due` : ''}, and
            about {money(forecast.perDay)} a day for the {forecast.daysLeft} {forecast.daysLeft === 1 ? 'day' : 'days'} left
            {forecast.basedOnHistory ? ', as in recent months' : ''}.
          </span>
        )}
      </Item>,
    );
  }
  for (const surge of surges) {
    const percent = Math.round((surge.soFar / surge.usual - 1) * 100);
    items.push(
      <Item key={`surge-${surge.category.id}`} icon="local_fire_department" tone="danger" to={`/transactions?type=expense&cat=${surge.category.id}&${range}`}>
        <strong className="font-semibold">{surge.category.name}</strong> is {percent}% above usual: {money(surge.soFar)} so far,
        against about {money(surge.usual)} by now.
      </Item>,
    );
  }
  for (const spend of unusual) {
    items.push(
      <Item
        key={`unusual-${spend.tx.id}`}
        icon="priority_high"
        to={`/transactions/${spend.tx.id}`}
        onDismiss={() => hide(unusualKey(spend.tx))}
      >
        <strong className="font-semibold">{money(spend.amount)}</strong> at {spend.tx.merchant} is your biggest{' '}
        {spend.category.name} payment in 6 months. It’s usually about {money(spend.usual)}.
      </Item>,
    );
  }

  if (items.length === 0) return null;
  const shown = compact ? items.slice(0, 2) : items;

  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 px-1 mb-2">
        <h2 className="text-h2 font-semibold text-fg">Worth a look</h2>
        {compact ? (
          <Link to="/stats" className="text-brand text-[15px] font-semibold py-1">
            {items.length > shown.length ? `${items.length - shown.length} more` : 'Insights'}
          </Link>
        ) : null}
      </div>
      <Card padding="none" className="p-2">
        <ul>{shown}</ul>
      </Card>
    </section>
  );
}

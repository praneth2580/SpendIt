import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getDailySpend, sumDays } from '../lib/aggregates';
import { formatCurrency } from '../lib/format';
import { dayOfMonth, getMonthStart } from '../lib/month';
import type { MonthPlan } from '../lib/monthPlan';
import type { Budget, Transaction } from '../store/types';

const W = 300;
const H = 90;

type SpendingPaceProps = {
  transactions: Transaction[];
  plan: MonthPlan;
  budget?: Budget;
  currency: string;
};

/** Answers "how much can I spend a day?" and shows spending against an even pace. */
export default function SpendingPace({ transactions, plan, budget, currency }: SpendingPaceProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const now = new Date();
  const today = dayOfMonth(now);
  const start = getMonthStart(now);
  const days = getDailySpend(transactions, now, budget);
  const total = days.length;
  const { limit, spent, left, bills, free, carried, daysLeft, perDay } = plan;
  const money = (value: number) => formatCurrency(value, currency, { maximumFractionDigits: 0 });
  const dayName = (day: number) =>
    new Date(start.getFullYear(), start.getMonth(), start.getDate() + day - 1).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
    });

  const cumulative = days.slice(0, today).map((_, index) => sumDays(days, index + 1));
  const top = Math.max(limit, spent, 1) * 1.04;
  const x = (day: number) => (total > 1 ? ((day - 1) / (total - 1)) * W : 0);
  const y = (value: number) => H - (value / top) * H;
  const line = cumulative.map((value, index) => `${x(index + 1)},${y(value)}`).join(' ');
  const shown = picked ?? today;
  const shownValue = cumulative[shown - 1] ?? 0;
  const ahead = spent - (limit * today) / total;

  const summary =
    limit <= 0
      ? 'So far this month'
      : left < 0
        ? `${money(-left)} over your ${money(limit)} budget`
        : ahead > 0
          ? `${money(ahead)} ahead of an even pace`
          : `${money(-ahead)} below an even pace`;

  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    setPicked(Math.min(today, Math.max(1, Math.round(ratio * (total - 1)) + 1)));
  };

  return (
    <section className="rounded-3xl bg-hero text-white p-5">
      {limit > 0 && left >= 0 ? (
        <>
          <h2 className="text-[16px] text-white/80">You can spend</h2>
          <p className="text-[2.75rem] leading-[1.1] font-semibold tabular-nums">
            {money(perDay)}
            <span className="text-[1.25rem] font-medium text-white/80"> a day</span>
          </p>
          <p className="text-[16px] text-white/80 tabular-nums mt-1">
            {free < 0
              ? `Bills still due are ${money(-free)} more than you have left`
              : `${money(free)} left for ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`}
          </p>
          {bills > 0 || carried > 0 ? (
            <p className="text-[14px] text-white/70 tabular-nums mt-0.5">
              {[
                bills > 0 && `${money(bills)} set aside for bills`,
                carried > 0 && `${money(carried)} carried over`,
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
          ) : null}
        </>
      ) : (
        <>
          <h2 className="text-[16px] text-white/80">You’ve spent</h2>
          <p className="text-[2.75rem] leading-[1.1] font-semibold tabular-nums">{money(spent)}</p>
          {limit <= 0 ? (
            <Link
              to="/settings/budgets"
              className="inline-block mt-1 text-[16px] font-semibold text-today"
            >
              Set a monthly budget
            </Link>
          ) : null}
        </>
      )}

      <div
        className="relative mt-5 h-24 touch-pan-y cursor-crosshair"
        role="img"
        aria-label={`Spending this month: ${money(spent)} by ${dayName(today)}. ${summary}.`}
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={() => setPicked(null)}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          fill="none"
        >
          <line x1="0" y1={H} x2={W} y2={H} stroke="white" strokeOpacity="0.25" vectorEffect="non-scaling-stroke" />
          {limit > 0 ? (
            <line
              x1="0"
              y1={y(limit / total)}
              x2={W}
              y2={y(limit)}
              stroke="white"
              strokeOpacity="0.55"
              strokeWidth="1.5"
              strokeDasharray="2 5"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
          <polygon points={`0,${H} ${line} ${x(today)},${H}`} fill="white" fillOpacity="0.12" />
          <polyline
            points={line}
            stroke="white"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {picked != null ? (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 w-px bg-white/50"
            style={{ left: `${(x(shown) / W) * 100}%` }}
          />
        ) : null}
        <span
          aria-hidden="true"
          className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-today ring-[3px] ring-hero"
          style={{ left: `${(x(shown) / W) * 100}%`, top: `${(y(shownValue) / H) * 100}%` }}
        />
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-3 text-[14px] tabular-nums">
        <span className="text-white/90">
          {picked != null ? `${money(shownValue)} spent by ${dayName(shown)}` : summary}
        </span>
        {limit > 0 ? (
          <span className="shrink-0 flex items-center gap-1.5 text-white/70">
            <span aria-hidden="true" className="w-4 border-t-2 border-dotted border-white/60" />
            Even pace
          </span>
        ) : null}
      </div>
    </section>
  );
}

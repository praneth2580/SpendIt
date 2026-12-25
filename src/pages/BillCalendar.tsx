import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import PageHeader from '../components/PageHeader';
import Card from '../components/ui/Card';
import { getBills, type Bill } from '../lib/billCalendar';
import { askForReminderPermission, BILL_REMINDER_OPTIONS } from '../lib/billReminders';
import { isNative } from '../lib/capacitor';
import { formatCurrency } from '../lib/format';
import { updateSettings } from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const KIND_ICON: Record<Bill['kind'], string> = {
  recurring: 'event_repeat',
  card: 'credit_card',
  loan: 'real_estate_agent',
};

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

export default function BillCalendar() {
  const dispatch = useAppDispatch();
  const { recurringRules, transactions, settings, loans } = useAppSelector((state) => state.app);
  const [shift, setShift] = useState(0);
  const [picked, setPicked] = useState<Date | null>(null);
  const money = (value: number) =>
    formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });

  const today = new Date();
  const month = new Date(today.getFullYear(), today.getMonth() + shift, 1);
  const next = new Date(month.getFullYear(), month.getMonth() + 1, 1);

  const bills = useMemo(() => {
    const now = new Date();
    return getBills(
      { recurringRules, transactions, settings, loans },
      new Date(now.getFullYear(), now.getMonth() + shift, 1),
      new Date(now.getFullYear(), now.getMonth() + shift + 1, 1),
    );
  }, [loans, recurringRules, settings, shift, transactions]);
  const outgoing = bills.filter((b) => b.type !== 'income');
  const total = outgoing.reduce((sum, b) => sum + b.amount, 0);
  const paid = outgoing.filter((b) => b.paid).reduce((sum, b) => sum + b.amount, 0);

  // Weeks start on Monday.
  const lead = (month.getDay() + 6) % 7;
  const days = Math.round((next.getTime() - month.getTime()) / 86_400_000);
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => {
    const day = i - lead + 1;
    return day >= 1 && day <= days ? new Date(month.getFullYear(), month.getMonth(), day) : null;
  });
  const shown = picked ? bills.filter((b) => sameDay(b.date, picked)) : bills;

  const go = (change: number) => {
    setShift((s) => s + change);
    setPicked(null);
  };

  const setReminder = async (value: string) => {
    const days = value === '' ? undefined : Number(value);
    if (days !== undefined) await askForReminderPermission();
    await dispatch(updateSettings({ billReminderDays: days }));
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Bill calendar" back={{ to: '/', label: 'Back to home' }} />

      <Card className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Previous month"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-fg hover:bg-surface-2"
          >
            <span aria-hidden="true" className="material-symbols-outlined">chevron_left</span>
          </button>
          <h2 className="min-w-0 flex-1 text-center text-h2 font-semibold text-fg">
            {month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
          </h2>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Next month"
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-fg hover:bg-surface-2"
          >
            <span aria-hidden="true" className="material-symbols-outlined">chevron_right</span>
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label="Days">
          {WEEKDAYS.map((day, i) => (
            <span key={i} aria-hidden="true" className="pb-1 text-[13px] font-medium text-muted">
              {day}
            </span>
          ))}
          {cells.map((date, i) => {
            if (!date) return <span key={i} />;
            const due = bills.filter((b) => sameDay(b.date, date));
            const isPicked = picked && sameDay(picked, date);
            const isToday = sameDay(date, today);
            return (
              <button
                key={i}
                type="button"
                aria-pressed={Boolean(isPicked)}
                aria-label={`${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}${
                  due.length ? `, ${due.length} ${due.length === 1 ? 'bill' : 'bills'}` : ''
                }`}
                onClick={() => setPicked(isPicked ? null : date)}
                className={clsx(
                  'flex h-12 flex-col items-center justify-center gap-1 rounded-xl text-[15px] tabular-nums',
                  isPicked ? 'bg-brand text-brand-fg' : 'hover:bg-surface-2',
                  !isPicked && isToday && 'ring-2 ring-inset ring-brand',
                  !isPicked && (due.length ? 'text-fg font-semibold' : 'text-muted'),
                )}
              >
                {date.getDate()}
                <span className="flex h-1.5 gap-0.5" aria-hidden="true">
                  {due.slice(0, 3).map((b) => (
                    <span
                      key={b.key}
                      className={clsx(
                        'h-1.5 w-1.5 rounded-full',
                        isPicked
                          ? 'bg-brand-fg'
                          : b.type === 'income'
                            ? 'bg-success'
                            : b.paid
                              ? 'bg-subtle'
                              : 'bg-brand',
                      )}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>

        <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-[14px]">
          <div>
            <dt className="text-muted">Paid</dt>
            <dd className="text-fg text-[16px] font-semibold tabular-nums">{money(paid)}</dd>
          </div>
          <div>
            <dt className="text-muted">Still to pay</dt>
            <dd className="text-fg text-[16px] font-semibold tabular-nums">{money(total - paid)}</dd>
          </div>
        </dl>
      </Card>

      <section>
        <div className="flex items-baseline justify-between gap-3 px-1 mb-2">
          <h2 className="text-h2 font-semibold text-fg">
            {picked
              ? picked.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
              : 'This month'}
          </h2>
          {picked ? (
            <button
              type="button"
              onClick={() => setPicked(null)}
              className="py-1 text-brand text-[15px] font-semibold"
            >
              Show all
            </button>
          ) : null}
        </div>
        <Card padding="none" className="p-2">
          {shown.length === 0 ? (
            <p className="px-2 py-6 text-center text-muted text-[15px]">
              {picked ? 'Nothing due on this day.' : 'No bills this month.'}
            </p>
          ) : (
            <ul>
              {shown.map((bill) => (
                <li key={bill.key}>
                  <Link
                    to={bill.to}
                    className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-surface-2"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-muted">
                      {bill.paid ? 'check_circle' : KIND_ICON[bill.kind]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-fg text-[16px] font-medium truncate">{bill.name}</span>
                      <span className="block text-muted text-[14px]">
                        {bill.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                        {bill.paid
                          ? bill.type === 'income'
                            ? ' · Received'
                            : ' · Paid'
                          : bill.date < new Date(today.getFullYear(), today.getMonth(), today.getDate())
                            ? ' · Overdue'
                            : ''}
                      </span>
                    </span>
                    <span
                      className={clsx(
                        'text-[16px] font-semibold tabular-nums',
                        bill.type === 'income' ? 'text-success' : bill.paid ? 'text-muted' : 'text-fg',
                      )}
                    >
                      {bill.type === 'income' ? '+' : ''}
                      {money(bill.amount)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <Card className="flex flex-col gap-2">
        <label className="flex items-center justify-between gap-4">
          <span className="text-fg text-[16px] font-medium">Remind me</span>
          <select
            value={settings.billReminderDays ?? ''}
            onChange={(event) => void setReminder(event.target.value)}
            className="input-field !w-44"
            disabled={!isNative}
          >
            {BILL_REMINDER_OPTIONS.map((option) => (
              <option key={option.label} value={option.days ?? ''}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <p className="text-muted text-[14px]">
          {isNative
            ? 'A notification at 9 am before each bill, card payment and EMI.'
            : 'Reminders work in the Android app.'}
        </p>
      </Card>
    </div>
  );
}

import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { getUpcomingBills } from '../lib/billCalendar';
import { onBillReminderTapped, scheduleBillReminders } from '../lib/billReminders';
import { useAppSelector } from '../store/hooks';

/** Days of bills to remind about; the app is usually opened again well before then. */
const AHEAD_DAYS = 45;

/** Keeps a reminder scheduled before each bill, when reminders are on. */
export function useBillReminders() {
  const navigate = useNavigate();
  const { hydrated, recurringRules, transactions, settings, loans } = useAppSelector((s) => s.app);
  const days = settings.billReminderDays;
  const bills = useMemo(
    () =>
      hydrated
        ? getUpcomingBills({ recurringRules, transactions, settings, loans }, AHEAD_DAYS)
        : [],
    [hydrated, loans, recurringRules, settings, transactions],
  );
  // Rescheduling cancels and adds every alarm, so only when the bills themselves change.
  const key = `${days}|${settings.currency}|${bills.map((b) => `${b.key}:${b.amount}`).join(',')}`;

  useEffect(() => {
    if (!hydrated) return;
    void scheduleBillReminders(bills, days, settings.currency);
    // `key` stands for bills, days and currency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, key]);

  useEffect(() => onBillReminderTapped(() => navigate('/calendar')), [navigate]);
}

import type { Bill } from './billCalendar';
import { isNative } from './capacitor';
import { formatCurrency } from './format';

const CHANNEL_ID = 'bill-reminders';
/** Below the ranges recurring payments use (50 000 and up). */
const ID_BASE = 40_000;
const ID_RANGE = 10_000;
/** Android keeps a limited number of alarms per app. */
const MAX_REMINDERS = 40;
const REMIND_AT_HOUR = 9;

export const BILL_REMINDER_OPTIONS = [
  { days: undefined, label: 'Off' },
  { days: 0, label: 'On the day' },
  { days: 1, label: '1 day before' },
  { days: 2, label: '2 days before' },
  { days: 3, label: '3 days before' },
] as const;

function idFor(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i += 1) h = (h * 31 + key.charCodeAt(i)) | 0;
  return ID_BASE + (Math.abs(h) % ID_RANGE);
}

function loadLocalNotifications() {
  return import('@capacitor/local-notifications');
}

function dueText(days: number): string {
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  return `Due in ${days} days`;
}

/** Replaces every bill reminder with ones for these bills. Android and iOS only. */
export async function scheduleBillReminders(
  bills: Bill[],
  daysBefore: number | undefined,
  currency: string,
  now = new Date(),
) {
  if (!isNative) return;
  try {
    const { LocalNotifications } = await loadLocalNotifications();
    const pending = await LocalNotifications.getPending();
    const old = pending.notifications.filter((n) => n.id >= ID_BASE && n.id < ID_BASE + ID_RANGE);
    if (old.length > 0) {
      await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) });
    }
    if (daysBefore === undefined) return;

    const notifications = bills
      .map((bill) => {
        const at = new Date(bill.date);
        at.setDate(at.getDate() - daysBefore);
        at.setHours(REMIND_AT_HOUR, 0, 0, 0);
        return { bill, at };
      })
      .filter(({ at }) => at > now)
      .slice(0, MAX_REMINDERS)
      .map(({ bill, at }) => ({
        id: idFor(bill.key),
        title: `${bill.name} · ${formatCurrency(bill.amount, currency)}`,
        body: `${dueText(daysBefore)}.`,
        channelId: CHANNEL_ID,
        schedule: { at, allowWhileIdle: true },
        extra: { billReminder: true },
        autoCancel: true,
      }));
    if (notifications.length === 0) return;

    const status = await LocalNotifications.checkPermissions();
    if (status.display !== 'granted') return;
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Bill reminders',
      description: 'Bills and EMIs coming up',
      importance: 4,
      visibility: 1,
    });
    await LocalNotifications.schedule({ notifications });
  } catch (error) {
    console.warn('[bill-reminders] schedule failed', error);
  }
}

/** Asks once, when reminders are turned on. */
export async function askForReminderPermission(): Promise<boolean> {
  if (!isNative) return false;
  try {
    const { LocalNotifications } = await loadLocalNotifications();
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return true;
    return (await LocalNotifications.requestPermissions()).display === 'granted';
  } catch {
    return false;
  }
}

/** Tapping a reminder opens the calendar. */
export function onBillReminderTapped(open: () => void): () => void {
  if (!isNative) return () => undefined;
  let remove: (() => void) | undefined;
  let cancelled = false;
  void loadLocalNotifications()
    .then(({ LocalNotifications }) =>
      LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
        if ((event.notification.extra as { billReminder?: boolean } | undefined)?.billReminder) open();
      }),
    )
    .then((handle) => {
      if (cancelled) void handle.remove();
      else remove = () => void handle.remove();
    })
    .catch((error) => console.warn('[bill-reminders] listener failed', error));
  return () => {
    cancelled = true;
    remove?.();
  };
}

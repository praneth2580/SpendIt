/**
 * The month that budgets, Home and Insights use. It can start on payday instead of the 1st.
 * The start day is one app-wide setting, so the store sets it here instead of every calculation
 * having to pass it on.
 */
let startDay = 1;

/** Every month has a 28th. */
export const LAST_START_DAY = 28;

export function setMonthStartDay(day: number | undefined) {
  startDay = Math.min(LAST_START_DAY, Math.max(1, Math.floor(day ?? 1) || 1));
}

/** First day of the month containing `date`, moved by `shift` months. */
export function getMonthStart(date: Date, shift = 0): Date {
  const back = date.getDate() < startDay ? 1 : 0;
  return new Date(date.getFullYear(), date.getMonth() - back + shift, startDay);
}

/** The first moment after the month containing `date`. */
export function getMonthEnd(date: Date): Date {
  return getMonthStart(date, 1);
}

export function isSameMonth(isoDate: string, month: Date): boolean {
  const date = new Date(isoDate);
  return date >= getMonthStart(month) && date < getMonthEnd(month);
}

const daysApart = (from: Date, to: Date) =>
  Math.round(
    (Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) -
      Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) /
      86_400_000,
  );

export function daysInMonth(date: Date): number {
  return daysApart(getMonthStart(date), getMonthEnd(date));
}

/** 1 for the first day of the month. */
export function dayOfMonth(date: Date): number {
  return daysApart(getMonthStart(date), date) + 1;
}

/** "December 2026", or "25 Nov to 24 Dec" when the month doesn't start on the 1st. */
export function getMonthLabel(date = new Date(), style: 'full' | 'name' | 'short' = 'full'): string {
  const start = getMonthStart(date);
  if (startDay === 1) {
    return start.toLocaleDateString('en-US', {
      month: style === 'short' ? 'short' : 'long',
      year: style === 'full' ? 'numeric' : undefined,
    });
  }
  const day = (value: Date) =>
    `${value.getDate()} ${value.toLocaleDateString('en-US', { month: 'short' })}`;
  if (style === 'short') return day(start);
  const last = getMonthEnd(date);
  last.setDate(last.getDate() - 1);
  return `${day(start)} to ${day(last)}`;
}

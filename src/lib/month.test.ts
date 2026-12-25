import { afterEach, describe, expect, it } from 'vitest';
import {
  dayOfMonth,
  daysInMonth,
  getMonthEnd,
  getMonthStart,
  isSameMonth,
  setMonthStartDay,
} from './month';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h);

afterEach(() => setMonthStartDay(1));

describe('months starting on the 1st', () => {
  it('starts on the 1st and ends at the next 1st', () => {
    expect(getMonthStart(at(2026, 2, 15))).toEqual(new Date(2026, 2, 1));
    expect(getMonthEnd(at(2026, 2, 15))).toEqual(new Date(2026, 3, 1));
  });

  it('moves by whole months', () => {
    expect(getMonthStart(at(2026, 0, 10), -1)).toEqual(new Date(2025, 11, 1));
    expect(getMonthStart(at(2026, 0, 10), 1)).toEqual(new Date(2026, 1, 1));
  });

  it('knows which month a date is in', () => {
    expect(isSameMonth(at(2026, 2, 31, 23).toISOString(), at(2026, 2, 1))).toBe(true);
    expect(isSameMonth(at(2026, 3, 1, 0).toISOString(), at(2026, 2, 1))).toBe(false);
  });

  it('counts days', () => {
    expect(daysInMonth(at(2026, 1, 10))).toBe(28);
    expect(daysInMonth(at(2028, 1, 10))).toBe(29);
    expect(dayOfMonth(at(2026, 2, 15))).toBe(15);
  });
});

describe('months starting on payday', () => {
  it('starts on the payday before the date', () => {
    setMonthStartDay(25);
    expect(getMonthStart(at(2026, 2, 15))).toEqual(new Date(2026, 1, 25));
    expect(getMonthStart(at(2026, 2, 25))).toEqual(new Date(2026, 2, 25));
    expect(getMonthStart(at(2026, 2, 26))).toEqual(new Date(2026, 2, 25));
    expect(getMonthEnd(at(2026, 2, 15))).toEqual(new Date(2026, 2, 25));
  });

  it('crosses the year', () => {
    setMonthStartDay(25);
    expect(getMonthStart(at(2026, 0, 10))).toEqual(new Date(2025, 11, 25));
    expect(getMonthStart(at(2026, 0, 10), 1)).toEqual(new Date(2026, 0, 25));
  });

  it('puts the day before payday in the earlier month', () => {
    setMonthStartDay(25);
    expect(isSameMonth(at(2026, 2, 24).toISOString(), at(2026, 2, 10))).toBe(true);
    expect(isSameMonth(at(2026, 2, 25, 0).toISOString(), at(2026, 2, 10))).toBe(false);
  });

  it('counts days from payday', () => {
    setMonthStartDay(25);
    // 25 Feb to 24 Mar
    expect(daysInMonth(at(2026, 2, 10))).toBe(28);
    expect(dayOfMonth(at(2026, 1, 25))).toBe(1);
    expect(dayOfMonth(at(2026, 2, 1))).toBe(5);
  });

  it('keeps the start day between 1 and 28', () => {
    setMonthStartDay(31);
    expect(getMonthStart(at(2026, 2, 30))).toEqual(new Date(2026, 2, 28));
    setMonthStartDay(0);
    expect(getMonthStart(at(2026, 2, 30))).toEqual(new Date(2026, 2, 1));
    setMonthStartDay(undefined);
    expect(getMonthStart(at(2026, 2, 30))).toEqual(new Date(2026, 2, 1));
  });
});

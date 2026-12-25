import { describe, expect, it } from 'vitest';
import type { Account, Goal } from '../store/types';
import { getGoalProgress } from './goals';

const goal = (changes: Partial<Goal> = {}): Goal => ({
  id: 'g1',
  name: 'Bike',
  target: 80_000,
  icon: 'two_wheeler',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...changes,
});

const account: Account = {
  id: 'a1',
  name: 'Savings',
  type: 'savings',
  icon: 'savings',
  color: 'primary',
  startingBalance: 0,
  balance: 20_000,
};

const now = new Date(2026, 11, 25);

describe('getGoalProgress', () => {
  it('adds up money put in and taken out by hand', () => {
    const progress = getGoalProgress(
      goal({
        contributions: [
          { id: '1', date: '2026-12-01', amount: 30_000 },
          { id: '2', date: '2026-12-10', amount: -10_000 },
        ],
      }),
      [],
      now,
    );
    expect(progress).toMatchObject({ saved: 20_000, left: 60_000, share: 0.25, reached: false });
  });

  it('follows an account’s balance', () => {
    expect(getGoalProgress(goal({ accountId: 'a1' }), [account], now).saved).toBe(20_000);
  });

  it('works out the monthly amount to reach the date', () => {
    // December to June, counting this month and the one the date is in.
    const progress = getGoalProgress(goal({ targetDate: '2027-06-30' }), [], now);
    expect(progress.monthsLeft).toBe(7);
    expect(progress.perMonth).toBeCloseTo(80_000 / 7);
  });

  it('is late once the date has passed', () => {
    const progress = getGoalProgress(goal({ targetDate: '2026-11-30' }), [], now);
    expect(progress.late).toBe(true);
    expect(progress.perMonth).toBeUndefined();
  });

  it('is reached at or above the target', () => {
    const progress = getGoalProgress(
      goal({ contributions: [{ id: '1', date: '2026-12-01', amount: 90_000 }] }),
      [],
      now,
    );
    expect(progress).toMatchObject({ reached: true, left: 0, share: 1 });
  });
});

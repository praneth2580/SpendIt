import type { Account, Goal } from '../store/types';
import { parseDay } from './loans';

export type GoalProgress = {
  saved: number;
  left: number;
  /** 0 to 1 */
  share: number;
  reached: boolean;
  /** To put aside each month to reach it by its date */
  perMonth?: number;
  monthsLeft?: number;
  /** The date has passed without reaching it */
  late: boolean;
};

export function getGoalSaved(goal: Goal, accounts: Account[]): number {
  if (goal.accountId) {
    const account = accounts.find((a) => a.id === goal.accountId);
    return account ? Math.max(0, account.balance) : 0;
  }
  return Math.max(0, (goal.contributions ?? []).reduce((total, c) => total + c.amount, 0));
}

/** Whole months from now until the date, counting this month when the day is still ahead. */
function monthsUntil(date: Date, now: Date): number {
  const months = (date.getFullYear() - now.getFullYear()) * 12 + date.getMonth() - now.getMonth();
  return date.getDate() >= now.getDate() ? months + 1 : months;
}

export function getGoalProgress(goal: Goal, accounts: Account[], now = new Date()): GoalProgress {
  const saved = getGoalSaved(goal, accounts);
  const left = Math.max(0, goal.target - saved);
  const reached = left === 0;
  const due = goal.targetDate ? parseDay(goal.targetDate) : undefined;
  const monthsLeft = due ? monthsUntil(due, now) : undefined;
  const late = Boolean(due && !reached && monthsLeft !== undefined && monthsLeft <= 0);
  return {
    saved,
    left,
    share: goal.target > 0 ? Math.min(1, saved / goal.target) : 1,
    reached,
    monthsLeft,
    perMonth: !reached && monthsLeft && monthsLeft > 0 ? left / monthsLeft : undefined,
    late,
  };
}

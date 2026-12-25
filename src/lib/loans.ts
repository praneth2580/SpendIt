import type { Loan } from '../store/types';
import { addMonths } from './recurring';

/** Longer than any real loan, for an EMI that barely covers the interest. */
const MAX_MONTHS = 1200;

const round2 = (value: number) => Math.round(value * 100) / 100;

/** yyyy-mm-dd as local midnight */
export function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

export function toDay(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

/** The usual equal monthly instalment. */
export function computeEmi(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const rate = annualRate / 12 / 100;
  if (rate === 0) return round2(principal / months);
  const growth = (1 + rate) ** months;
  return round2((principal * rate * growth) / (growth - 1));
}

export function loanEmi(loan: Loan): number {
  return loan.emi ?? computeEmi(loan.principal, loan.annualRate, loan.tenureMonths);
}

export type LoanPayment = {
  /** From 1 */
  number: number;
  date: Date;
  amount: number;
  interest: number;
  principal: number;
  /** Still owed after this payment */
  balance: number;
};

/** Every EMI until the loan is paid off. Empty when the EMI doesn't even cover the interest. */
export function loanSchedule(loan: Loan): LoanPayment[] {
  const rate = loan.annualRate / 12 / 100;
  const emi = loanEmi(loan);
  const first = parseDay(loan.firstEmiOn);
  const payments: LoanPayment[] = [];
  let balance = loan.principal;

  for (let number = 1; balance > 0 && number <= MAX_MONTHS; number++) {
    const interest = round2(balance * rate);
    let principal = round2(emi - interest);
    if (principal <= 0) return [];
    // The last EMI pays what is left, including paise lost to rounding.
    const last = balance - principal < 1 || (!loan.emi && number >= loan.tenureMonths);
    if (last) principal = round2(balance);
    balance = round2(balance - principal);
    payments.push({
      number,
      date: addMonths(first, number - 1, first.getDate()),
      amount: round2(principal + interest),
      interest,
      principal,
      balance,
    });
  }
  return payments;
}

export type LoanStatus = {
  emi: number;
  /** EMIs due up to today, taken as paid */
  paid: number;
  total: number;
  outstanding: number;
  principalPaid: number;
  interestPaid: number;
  totalInterest: number;
  next?: LoanPayment;
  endsOn?: Date;
  /** The EMI doesn't cover the interest, so it never ends */
  neverEnds: boolean;
};

export function getLoanStatus(loan: Loan, today = new Date()): LoanStatus {
  const schedule = loanSchedule(loan);
  const endOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const done = schedule.filter((p) => p.date < endOfToday);
  const sum = (list: LoanPayment[], pick: (p: LoanPayment) => number) =>
    round2(list.reduce((total, p) => total + pick(p), 0));
  return {
    emi: loanEmi(loan),
    paid: done.length,
    total: schedule.length,
    outstanding: done.length > 0 ? done[done.length - 1]!.balance : loan.principal,
    principalPaid: sum(done, (p) => p.principal),
    interestPaid: sum(done, (p) => p.interest),
    totalInterest: sum(schedule, (p) => p.interest),
    next: schedule[done.length],
    endsOn: schedule[schedule.length - 1]?.date,
    neverEnds: schedule.length === 0 && loan.principal > 0,
  };
}

import { Link } from 'react-router-dom';
import { formatCurrency } from '../lib/format';
import { getMonthEnd, getMonthStart } from '../lib/month';
import { daysBetween } from '../lib/recurring';
import { getSalary, nextSalary, SALARY_ICON } from '../lib/salary';
import { useAppSelector } from '../store/hooks';
import Card from './ui/Card';

/** A salary the next one is this many days away at most, to be worth mentioning. */
const EXPECTED_WITHIN_DAYS = 10;

/** "Salary of ₹85,000 came in on 1 Dec", or when the next one is due. */
export default function SalaryNote() {
  const { transactions, recurringRules, settings } = useAppSelector((s) => s.app);
  const money = (value: number) => formatCurrency(value, settings.currency, { maximumFractionDigits: 0 });
  const now = new Date();
  const got = getSalary(transactions, getMonthStart(now), getMonthEnd(now));
  const next = nextSalary(recurringRules);
  const due = next ? new Date(next.nextRunAt) : undefined;
  const days = due ? daysBetween(due, now) : undefined;

  let text: string;
  let to: string;
  if (got.last) {
    const on = new Date(got.last.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    text =
      got.total > Math.abs(got.last.amount)
        ? `Salary of ${money(got.total)} came in this month, the last on ${on}`
        : `Salary of ${money(got.total)} came in on ${on}`;
    to = `/transactions/${got.last.id}`;
  } else if (next && due && days !== undefined && days <= EXPECTED_WITHIN_DAYS) {
    const when = due <= now && days > 0 ? 'is overdue' : days === 0 ? 'is due today' : days === 1 ? 'is due tomorrow' : `is due in ${days} days`;
    text = `Salary of ${money(next.amount)} ${when}`;
    to = '/settings/recurring';
  } else {
    return null;
  }

  return (
    <Link to={to} className="block rounded-2xl hover:opacity-90">
      <Card className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-success-muted text-success"
        >
          <span className="material-symbols-outlined text-[20px]">{SALARY_ICON}</span>
        </span>
        <span className="min-w-0 flex-1 text-[15px] text-fg">{text}</span>
        <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-subtle">chevron_right</span>
      </Card>
    </Link>
  );
}

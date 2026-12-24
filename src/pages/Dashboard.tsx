import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import BackupNotice from '../components/BackupNotice';
import BudgetBar from '../components/BudgetBar';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import SpendingPace from '../components/SpendingPace';
import TransactionRow from '../components/TransactionRow';
import Card from '../components/ui/Card';
import { useTransactionRow } from '../hooks/useTransactionRow';
import { computeBudgetSpent, findOverallMonthlyBudget } from '../lib/aggregates';
import { getMonthPlan } from '../lib/monthPlan';
import { getBudgetLimit } from '../lib/rollover';
import { formatCurrency, getCurrentMonthLabel } from '../lib/format';
import { daysBetween } from '../lib/recurring';
import { useAppSelector } from '../store/hooks';

const UPCOMING_DAYS = 30;

function dueLabel(nextRunAt: string, now: Date): string {
  const due = new Date(nextRunAt);
  const days = daysBetween(due, now);
  if (due <= now && days > 0) return 'Overdue';
  if (days === 0) return 'Today';
  return days === 1 ? 'Tomorrow' : `In ${days} days`;
}

function SectionTitle({ title, to, action }: { title: string; to: string; action: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-1 mb-2">
      <h2 className="text-h2 font-semibold text-fg">{title}</h2>
      <Link to={to} className="text-brand text-[15px] font-semibold py-1">
        {action}
      </Link>
    </div>
  );
}

export default function Dashboard() {
  const { user, transactions, settings, accounts, budgets, recurringRules } = useAppSelector(
    (state) => state.app,
  );
  const rowProps = useTransactionRow();
  const currency = settings.currency;
  const money = (value: number) => formatCurrency(value, currency, { maximumFractionDigits: 0 });

  const overall = useMemo(() => findOverallMonthlyBudget(budgets), [budgets]);
  const plan = getMonthPlan({ user, transactions, settings, budgets, recurringRules });
  const otherBudgets = budgets.filter((b) => b.active && b.id !== overall?.id).slice(0, 3);
  const upcoming = useMemo(() => {
    const until = new Date();
    until.setDate(until.getDate() + UPCOMING_DAYS);
    return recurringRules
      .filter((rule) => rule.active && new Date(rule.nextRunAt) <= until)
      .sort((a, b) => a.nextRunAt.localeCompare(b.nextRunAt))
      .slice(0, 3);
  }, [recurringRules]);
  const now = new Date();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={getCurrentMonthLabel()} />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start">
        <div className="min-w-0 flex flex-col gap-6">
          <SpendingPace
            transactions={transactions}
            plan={plan}
            budget={overall}
            currency={currency}
          />
          <BackupNotice />

          {otherBudgets.length > 0 ? (
            <section>
              <SectionTitle title="Budgets" to="/settings/budgets" action="Manage" />
              <Card>
                <ul className="flex flex-col gap-4">
                  {otherBudgets.map((budget) => {
                    const spent = computeBudgetSpent(budget, transactions);
                    const limit = getBudgetLimit(budget, transactions);
                    const left = limit - spent;
                    return (
                      <li key={budget.id}>
                        <span className="flex items-baseline justify-between gap-3 mb-1.5">
                          <span className="text-fg text-[16px] font-medium truncate">
                            {budget.name}
                          </span>
                          <span className="shrink-0 text-[15px] tabular-nums text-muted">
                            {left >= 0
                              ? `${money(left)} left of ${money(limit)}`
                              : `${money(-left)} over`}
                          </span>
                        </span>
                        <BudgetBar spent={spent} limit={limit} />
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ) : null}

          <section>
            <SectionTitle title="Balance" to="/settings/accounts" action="Accounts" />
            <Card>
              <p className="text-[1.75rem] leading-tight font-semibold text-fg tabular-nums">
                {formatCurrency(user.totalNetWorth, currency)}
              </p>
              <ul className="mt-2 -mb-1">
                {accounts.map((account) => (
                  <li key={account.id}>
                    <Link
                      to={`/transactions?acc=${account.id}`}
                      className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-muted">
                        {account.icon}
                      </span>
                      <span className="min-w-0 flex-1 text-[16px] text-fg truncate">
                        {account.name}
                      </span>
                      <span className="text-[16px] text-fg font-medium tabular-nums">
                        {formatCurrency(account.balance, currency, { showSign: account.balance < 0 })}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        </div>

        <div className="min-w-0 flex flex-col gap-6">
          {upcoming.length > 0 ? (
            <section>
              <SectionTitle title="Coming up" to="/settings/recurring" action="See all" />
              <Card>
                <ul className="flex flex-col gap-3">
                  {upcoming.map((rule) => (
                    <li key={rule.id} className="flex items-center gap-3 text-[16px]">
                      <span className="min-w-0 flex-1 text-fg font-medium truncate">
                        {rule.name}
                      </span>
                      <span className="text-muted text-[15px]">{dueLabel(rule.nextRunAt, now)}</span>
                      <span className="w-20 text-right text-fg font-semibold tabular-nums">
                        {rule.type === 'income' ? '+' : ''}
                        {money(rule.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ) : null}

          <section>
            <SectionTitle title="Latest" to="/transactions" action="See all" />
            <Card padding="none" className="p-2">
              {transactions.length === 0 ? (
                <EmptyState
                  icon="receipt_long"
                  title="Nothing here yet"
                  description="Add what you spent today to get started."
                  action={{ label: 'Add transaction', to: '/add' }}
                />
              ) : (
                transactions.slice(0, 5).map((tx) => <TransactionRow key={tx.id} {...rowProps(tx)} />)
              )}
            </Card>
          </section>
        </div>
      </div>
    </div>
  );
}

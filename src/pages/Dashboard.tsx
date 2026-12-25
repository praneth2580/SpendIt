import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import BackupNotice from '../components/BackupNotice';
import RestorePrompt from '../components/RestorePrompt';
import SalaryNote from '../components/SalaryNote';
import BudgetBar from '../components/BudgetBar';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import SmartInsights from '../components/SmartInsights';
import SpendingPace from '../components/SpendingPace';
import TransactionRow from '../components/TransactionRow';
import Card from '../components/ui/Card';
import { useRecurringSuggestions } from '../hooks/useRecurringSuggestions';
import { useTransactionRow } from '../hooks/useTransactionRow';
import { computeBudgetSpent, findOverallMonthlyBudget } from '../lib/aggregates';
import { getMonthPlan } from '../lib/monthPlan';
import { getBudgetLimit } from '../lib/rollover';
import { getMonthLabel } from '../lib/month';
import { formatCurrency } from '../lib/format';
import { daysBetween } from '../lib/recurring';
import { getUnpaidCardBills } from '../lib/cardBills';
import { getGoalProgress } from '../lib/goals';
import { getPerformance } from '../lib/investments';
import { updateSettings } from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';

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
  const { user, transactions, settings, accounts, budgets, recurringRules, goals, investments } =
    useAppSelector((state) => state.app);
  const invested = useMemo(() => getPerformance(investments), [investments]);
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
  const dispatch = useAppDispatch();
  const cardBills = getUnpaidCardBills(settings.cardBills);
  const { repeats, prices } = useRecurringSuggestions();
  const noticed = repeats.length + prices.length;
  const markPaid = (id: string) =>
    void dispatch(
      updateSettings({
        cardBills: settings.cardBills?.map((b) => (b.id === id ? { ...b, paid: true } : b)),
      }),
    );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={getMonthLabel()} />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start">
        <div className="min-w-0 flex flex-col gap-6">
          <SpendingPace
            transactions={transactions}
            plan={plan}
            budget={overall}
            currency={currency}
          />
          <SalaryNote />
          <RestorePrompt />
          <BackupNotice />
          <SmartInsights compact />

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

          {investments.length > 0 ? (
            <section>
              <SectionTitle title="Investments" to="/investments" action="See all" />
              <Link to="/investments" className="block rounded-2xl hover:opacity-90">
                <Card>
                  <p className="text-[1.75rem] leading-tight font-semibold text-fg tabular-nums">
                    {money(invested.value)}
                  </p>
                  <p className={`text-[15px] font-medium tabular-nums ${invested.gain >= 0 ? 'text-success' : 'text-danger'}`}>
                    {invested.gain >= 0 ? '+' : '−'}
                    {money(Math.abs(invested.gain))} on {money(invested.invested)} put in
                  </p>
                </Card>
              </Link>
            </section>
          ) : null}

          {goals.length > 0 ? (
            <section>
              <SectionTitle title="Goals" to="/goals" action="See all" />
              <Card>
                <ul className="flex flex-col gap-4">
                  {goals.slice(0, 3).map((goal) => {
                    const progress = getGoalProgress(goal, accounts);
                    return (
                      <li key={goal.id}>
                        <span className="flex items-baseline justify-between gap-3 mb-1.5">
                          <span className="text-fg text-[16px] font-medium truncate">{goal.name}</span>
                          <span className="shrink-0 text-[15px] tabular-nums text-muted">
                            {money(progress.saved)} of {money(goal.target)}
                          </span>
                        </span>
                        <BudgetBar spent={Math.min(progress.saved, goal.target)} limit={goal.target} />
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
          {upcoming.length + cardBills.length + noticed > 0 ? (
            <section>
              <SectionTitle title="Coming up" to="/calendar" action="Calendar" />
              <Card>
                <ul className="flex flex-col gap-3">
                  {cardBills.map((bill) => (
                    <li key={bill.id} className="flex items-center gap-3 text-[16px]">
                      <span className="min-w-0 flex-1">
                        <span className="block text-fg font-medium truncate">{bill.name} bill</span>
                        <button
                          type="button"
                          onClick={() => markPaid(bill.id)}
                          aria-label={`Mark ${bill.name} bill as paid`}
                          className="-my-1 py-2 text-brand text-[15px] font-semibold"
                        >
                          Mark as paid
                        </button>
                      </span>
                      <span className="text-muted text-[15px]">
                        {dueLabel(`${bill.dueOn}T00:00:00`, now)}
                      </span>
                      <span className="w-20 text-right text-fg font-semibold tabular-nums">
                        {money(bill.amount)}
                      </span>
                    </li>
                  ))}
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
                {noticed > 0 ? (
                  <Link
                    to="/settings/recurring"
                    className="mt-2 -mb-1 block py-2 text-brand text-[15px] font-semibold first:mt-0"
                  >
                    {prices.length > 0
                      ? `${prices[0]!.rule.name} changed price`
                      : `${repeats[0]!.last.merchant} looks recurring`}
                    {noticed > 1 ? ` and ${noticed - 1} more` : ''}
                  </Link>
                ) : null}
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

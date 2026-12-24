import { formatCurrency } from '../lib/format';
import { useRecurringSuggestions } from '../hooks/useRecurringSuggestions';
import type { PriceChange, RepeatCharge } from '../lib/subscriptions';
import { refreshRecurring, updateSettings, upsertRecurringRule } from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import Button from './ui/Button';
import Card from './ui/Card';

function howOften({ cadence, interval }: RepeatCharge): string {
  if (cadence === 'weekly') return 'every week';
  if (interval === 12) return 'every year';
  return interval === 1 ? 'every month' : `every ${interval} months`;
}

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Repeat payments that aren't set up yet, and recurring payments that changed price. */
export default function RecurringSuggestions() {
  const dispatch = useAppDispatch();
  const { settings, accounts } = useAppSelector((s) => s.app);
  const { repeats, prices } = useRecurringSuggestions();
  const money = (value: number) => formatCurrency(value, settings.currency);
  if (repeats.length + prices.length === 0) return null;

  const hide = (key: string) =>
    void dispatch(
      updateSettings({ hiddenSuggestions: [...(settings.hiddenSuggestions ?? []), key] }),
    );
  const add = ({ last, cadence, interval, nextRunAt }: RepeatCharge) =>
    void dispatch(
      upsertRecurringRule({
        name: last.merchant,
        amount: Math.abs(last.amount),
        type: 'expense',
        cadence,
        interval,
        startDate: last.createdAt.slice(0, 10),
        nextRunAt,
        active: true,
        categoryId: last.categoryId,
        accountId: last.accountId ?? accounts[0]?.id,
      }),
    );
  const updatePrice = async ({ rule, amount }: PriceChange) => {
    await dispatch(upsertRecurringRule({ ...rule, amount })).unwrap();
    // A due payment that was waiting because of its amount fits now.
    await dispatch(refreshRecurring());
  };

  return (
    <section>
      <h2 className="text-h2 font-semibold text-fg px-1 mb-2">Noticed in your payments</h2>
      <Card padding="none" className="divide-y divide-border">
        {prices.map((change) => (
          <div key={change.key} className="p-4">
            <p className="text-fg text-[16px] font-medium">
              {change.rule.name} went {change.amount > change.rule.amount ? 'up' : 'down'} to{' '}
              {money(change.amount)}
            </p>
            <p className="text-muted text-[14px]">
              It was {money(change.rule.amount)}. Paid on {shortDate(change.paidAt)}.
            </p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => void updatePrice(change)}>
                Update amount
              </Button>
              <Button size="sm" variant="secondary" onClick={() => hide(change.key)}>
                Keep {money(change.rule.amount)}
              </Button>
            </div>
          </div>
        ))}
        {repeats.map((repeat) => (
          <div key={repeat.key} className="p-4">
            <p className="flex items-baseline justify-between gap-3 text-fg text-[16px] font-medium">
              <span className="truncate">{repeat.last.merchant}</span>
              <span className="shrink-0 tabular-nums">{money(Math.abs(repeat.last.amount))}</span>
            </p>
            <p className="text-muted text-[14px]">
              Paid {repeat.times} times, {howOften(repeat)}. Next around{' '}
              {shortDate(repeat.nextRunAt)}.
            </p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => add(repeat)}>
                Add as recurring
              </Button>
              <Button size="sm" variant="secondary" onClick={() => hide(repeat.key)}>
                Not recurring
              </Button>
            </div>
          </div>
        ))}
      </Card>
    </section>
  );
}

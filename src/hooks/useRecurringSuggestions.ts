import { useMemo } from 'react';
import { findPriceChanges, findRepeatCharges } from '../lib/subscriptions';
import { useAppSelector } from '../store/hooks';

export function useRecurringSuggestions() {
  const { transactions, recurringRules, settings, categories } = useAppSelector((s) => s.app);
  const hidden = settings.hiddenSuggestions;
  return useMemo(
    () => ({
      repeats: findRepeatCharges(
        transactions,
        recurringRules,
        hidden,
        categories.map((c) => c.name),
      ),
      prices: findPriceChanges(transactions, recurringRules, hidden),
    }),
    [transactions, recurringRules, hidden, categories],
  );
}

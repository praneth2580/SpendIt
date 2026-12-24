import { useEffect } from 'react';
import { getBudgetWidgetData } from '../lib/budgetWidget';
import { isAndroid } from '../lib/capacitor';
import { useAppSelector } from '../store/hooks';

/** Keeps the Android home screen widget in step with the app. */
export function useBudgetWidget() {
  const { hydrated, transactions, budgets, recurringRules, user, settings } = useAppSelector(
    (s) => s.app,
  );

  useEffect(() => {
    if (!hydrated || !isAndroid) return;
    const data = getBudgetWidgetData({ transactions, budgets, recurringRules, user, settings });
    void import('../plugins/spendt-background')
      .then(({ SpendtBackground }) => SpendtBackground.syncBudgetWidget(data))
      .catch((error) => console.warn('[budget-widget] sync failed', error));
  }, [budgets, hydrated, recurringRules, settings, transactions, user]);
}

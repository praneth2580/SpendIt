import { useEffect } from 'react';
import {
  getBillsWidgetData,
  getBudgetWidgetData,
  getTodayWidgetData,
} from '../lib/budgetWidget';
import { isAndroid } from '../lib/capacitor';
import { getCurrencySymbol } from '../lib/format';
import { useAppSelector } from '../store/hooks';

/** Keeps the Android home screen widgets in step with the app. */
export function useBudgetWidget() {
  const { hydrated, transactions, budgets, recurringRules, user, settings, loans } =
    useAppSelector((s) => s.app);

  useEffect(() => {
    if (!hydrated || !isAndroid) return;
    const data = getBudgetWidgetData({ transactions, budgets, recurringRules, user, settings });
    const symbol = getCurrencySymbol(settings.currency);
    const today = getTodayWidgetData(transactions);
    const bills = getBillsWidgetData({ recurringRules, transactions, settings, loans });
    void import('../plugins/spendt-background')
      .then(({ SpendtBackground }) =>
        Promise.all([
          SpendtBackground.syncBudgetWidget(data),
          SpendtBackground.syncTodayWidget({ ...today, symbol }),
          SpendtBackground.syncBillsWidget({ billsJson: JSON.stringify(bills), symbol }),
        ]),
      )
      .catch((error) => console.warn('[budget-widget] sync failed', error));
  }, [budgets, hydrated, loans, recurringRules, settings, transactions, user]);
}

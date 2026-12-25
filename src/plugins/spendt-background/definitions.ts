import type { BudgetWidgetData, TodayWidgetData } from '../../lib/budgetWidget';

export interface SpendtBackgroundPlugin {
  syncRecurringSchedule(options: {
    rulesJson: string;
    applyMode: string;
  }): Promise<void>;
  syncSmsSettings(options: {
    smsAutoImport: boolean;
    smsImportMode: string;
    /** Learned names by the bank's name in lower case */
    namesJson: string;
    /** Learned categories ({ id, name }) by the bank's name in lower case */
    categoriesJson: string;
    /** Most used categories ([{ id, name }]), offered when nothing was learned */
    topCategoriesJson: string;
  }): Promise<void>;
  syncBudgetWidget(options: BudgetWidgetData): Promise<void>;
  syncTodayWidget(options: TodayWidgetData & { symbol: string }): Promise<void>;
  syncBillsWidget(options: {
    /** WidgetBill[] */
    billsJson: string;
    symbol: string;
  }): Promise<void>;
  openExactAlarmSettings(): Promise<void>;
}

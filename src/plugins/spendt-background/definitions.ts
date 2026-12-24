import type { BudgetWidgetData } from '../../lib/budgetWidget';

export interface SpendtBackgroundPlugin {
  syncRecurringSchedule(options: {
    rulesJson: string;
    applyMode: string;
  }): Promise<void>;
  syncSmsSettings(options: {
    smsAutoImport: boolean;
    smsImportMode: string;
  }): Promise<void>;
  syncBudgetWidget(options: BudgetWidgetData): Promise<void>;
  openExactAlarmSettings(): Promise<void>;
}

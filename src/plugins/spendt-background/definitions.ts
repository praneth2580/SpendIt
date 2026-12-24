import type { BudgetWidgetData } from '../../lib/budgetWidget';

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
  }): Promise<void>;
  syncBudgetWidget(options: BudgetWidgetData): Promise<void>;
  openExactAlarmSettings(): Promise<void>;
}

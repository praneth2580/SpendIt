import type { SpendtBackgroundPlugin } from './definitions';

export class SpendtBackgroundWeb implements SpendtBackgroundPlugin {
  async syncRecurringSchedule(): Promise<void> {
    // no-op on web
  }

  async syncSmsSettings(): Promise<void> {
    // no-op on web
  }

  async syncBudgetWidget(): Promise<void> {
    // no-op on web
  }

  async syncTodayWidget(): Promise<void> {
    // no-op on web
  }

  async syncBillsWidget(): Promise<void> {
    // no-op on web
  }

  async openExactAlarmSettings(): Promise<void> {
    // no-op on web
  }
}

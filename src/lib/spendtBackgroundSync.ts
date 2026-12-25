import type { AppSettings, RecurringRule } from '../store/types';
import { isAndroid } from './capacitor';
import type { CategoryChoice } from './learnedNames';

let exactAlarmPrompted = false;

export async function syncNativeBackgroundSchedule(
  rules: RecurringRule[],
  settings: AppSettings,
): Promise<void> {
  if (!isAndroid) return;
  try {
    const { SpendtBackground } = await import('../plugins/spendt-background');
    await SpendtBackground.syncRecurringSchedule({
      rulesJson: JSON.stringify(rules),
      applyMode: settings.recurringApplyMode ?? 'smart',
    });
    if (
      !exactAlarmPrompted &&
      (settings.recurringApplyMode ?? 'smart') !== 'auto'
    ) {
      exactAlarmPrompted = true;
      await SpendtBackground.openExactAlarmSettings();
    }
  } catch (error) {
    console.warn('[spendt-background] native sync failed', error);
  }
}

/** Android reads messages while the app is closed, so it needs its own copy of the setting. */
export async function syncNativeSmsSettings(
  settings: Pick<AppSettings, 'smsAutoImport' | 'smsImportMode'>,
  learned: {
    names: Record<string, string>;
    categories: Record<string, CategoryChoice>;
    topCategories: CategoryChoice[];
  },
): Promise<void> {
  if (!isAndroid) return;
  try {
    const { SpendtBackground } = await import('../plugins/spendt-background');
    await SpendtBackground.syncSmsSettings({
      smsAutoImport: settings.smsAutoImport,
      smsImportMode: settings.smsImportMode,
      namesJson: JSON.stringify(learned.names),
      categoriesJson: JSON.stringify(learned.categories),
      topCategoriesJson: JSON.stringify(learned.topCategories),
    });
  } catch (error) {
    console.warn('[spendt-background] sms settings sync failed', error);
  }
}

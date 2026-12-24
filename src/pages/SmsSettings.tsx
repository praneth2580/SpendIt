import { useState } from 'react';
import PageHeader from '../components/PageHeader';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { isAndroid } from '../lib/capacitor';
import { ensureRecurringNotificationPermission } from '../lib/recurringNotifications';
import { getUpiSmsPermissionStatus, requestUpiSmsPermission } from '../lib/upiSms';
import { updateSettings } from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import type { SmsImportMode } from '../store/types';

export default function SmsSettings() {
  const dispatch = useAppDispatch();
  const { settings, extractionRules } = useAppSelector((state) => state.app);
  const [smsPermission, setSmsPermission] = useState<string | null>(null);
  const [smsBusy, setSmsBusy] = useState(false);

  const refreshSmsPermission = async () => {
    if (!isAndroid) return;
    const status = await getUpiSmsPermissionStatus();
    setSmsPermission(status);
  };

  const toggleSmsImport = async (enabled: boolean) => {
    if (!isAndroid) return;
    setSmsBusy(true);
    try {
      if (enabled) {
        const status = await requestUpiSmsPermission();
        setSmsPermission(status);
        if (status !== 'granted') return;
        // Payments added while the app is closed are shown as notifications.
        await ensureRecurringNotificationPermission();
      }
      await dispatch(updateSettings({ smsAutoImport: enabled }));
    } finally {
      setSmsBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Bank SMS" back={{ to: '/settings', label: 'Back to settings' }} />
      <Card>
        {isAndroid ? (
          <div className="flex flex-col gap-4">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-fg text-[14px]">Add payments from messages</span>
              <input
                type="checkbox"
                className="h-5 w-5 accent-brand"
                checked={settings.smsAutoImport}
                disabled={smsBusy}
                onChange={(event) => void toggleSmsImport(event.target.checked)}
                onFocus={() => void refreshSmsPermission()}
              />
            </label>

            {smsPermission && smsPermission !== 'granted' && settings.smsAutoImport ? (
              <p className="text-danger text-[13px]">
                SMS permission is required. Toggle off and on again to grant access.
              </p>
            ) : null}

            <div className="flex flex-col gap-2">
              <span className="text-fg text-[14px] font-medium">If the app is open</span>
              <select
                value={settings.smsImportMode}
                disabled={!settings.smsAutoImport}
                onChange={(event) =>
                  void dispatch(
                    updateSettings({
                      smsImportMode: event.target.value as SmsImportMode,
                    }),
                  )
                }
                className="input-field"
              >
                <option value="confirm">Ask me what it was for</option>
                <option value="auto">Add it without asking</option>
              </select>
              <p className="text-muted text-[14px]">
                If the app is closed, the payment is added and you get a notification. Tap it to
                change the name or category.
              </p>
            </div>
          </div>
        ) : (
          <p className="text-muted text-[15px]">
            Reading bank and UPI messages works only in the Android app. You can still prepare the
            rules here.
          </p>
        )}
      </Card>
      <Card>
        <h2 className="text-h2 font-semibold text-fg">Rules</h2>
        <p className="text-muted text-[15px] mt-1 mb-4">
          {extractionRules.length} {extractionRules.length === 1 ? 'rule sets' : 'rules set'} the
          category and account for messages.
        </p>
        <Button to="/settings/extraction-rules" variant="secondary" fullWidth>
          Edit rules
        </Button>
      </Card>
    </div>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import ConfirmDialog from '../components/ConfirmDialog';
import PageHeader from '../components/PageHeader';
import Card from '../components/ui/Card';
import ThemeToggle from '../components/ui/ThemeToggle';
import { useLockConfig } from '../lib/appLock';
import { isAndroid } from '../lib/capacitor';
import { DOCUMENTS_FOLDER, isAutoBackupOn, useBackupStatus } from '../lib/backup';
import { unlinkSyncFile, useCloudSyncStatus } from '../lib/cloudSync';
import { clearAppData, updateSettings } from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'] as const;
/** The published page, so it opens the same from the app and the website. */
const PRIVACY_URL = 'https://praneth2580.github.io/SpendIt/privacy.html';

type RowProps = { to: string; icon: string; label: string; value?: string };

function Row({ to, icon, label, value }: RowProps) {
  return (
    <Link
      to={to}
      className="flex min-h-[3.25rem] items-center gap-3 rounded-xl px-2 hover:bg-surface-2"
    >
      <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-muted">{icon}</span>
      <span className="min-w-0 flex-1 text-fg text-[16px] font-medium truncate">{label}</span>
      {value ? <span className="text-muted text-[15px]">{value}</span> : null}
      <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-subtle">chevron_right</span>
    </Link>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-h2 font-semibold text-fg px-1 mb-2">{title}</h2>
      <Card padding="none" className="p-2">
        {children}
      </Card>
    </section>
  );
}

export default function Settings() {
  const dispatch = useAppDispatch();
  const { settings, categories, accounts, budgets, recurringRules, people, goals, loans, investments } =
    useAppSelector((state) => state.app);
  const lock = useLockConfig();
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const backup = useBackupStatus();
  const sync = useCloudSyncStatus();

  const clearDatabase = async () => {
    setClearing(true);
    try {
      // Otherwise sync would bring everything back.
      await unlinkSyncFile();
      await dispatch(clearAppData()).unwrap();
      setConfirmClear(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" back={{ to: '/', label: 'Back to home' }} />

      <Group title="Your money">
        <Row to="/settings/accounts" icon="account_balance" label="Accounts" value={String(accounts.length)} />
        <Row to="/settings/categories" icon="category" label="Categories" value={String(categories.length)} />
        <Row to="/settings/budgets" icon="savings" label="Budgets" value={String(budgets.length)} />
        <Row to="/settings/recurring" icon="event_repeat" label="Recurring" value={String(recurringRules.length)} />
        <Row to="/people" icon="group" label="People" value={String(people.length)} />
      </Group>

      <Group title="Plans">
        <Row to="/investments" icon="trending_up" label="Investments" value={String(investments.length)} />
        <Row to="/goals" icon="savings" label="Goals" value={String(goals.length)} />
        <Row to="/loans" icon="real_estate_agent" label="Loans" value={String(loans.length)} />
        <Row to="/calendar" icon="calendar_month" label="Bill calendar" />
      </Group>

      <Group title="Automation">
        <Row
          to="/settings/sms"
          icon="sms"
          label="Bank SMS"
          value={isAndroid ? (settings.smsAutoImport ? 'On' : 'Off') : 'Android only'}
        />
      </Group>

      <Group title="Appearance">
        <div className="p-2 flex flex-col gap-4">
          <ThemeToggle />
          <label className="flex items-center justify-between gap-4">
            <span className="text-fg text-[16px] font-medium">Currency</span>
            <select
              value={settings.currency}
              onChange={(event) => void dispatch(updateSettings({ currency: event.target.value }))}
              className="input-field !w-28"
            >
              {CURRENCIES.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Group>

      <Group title="Privacy">
        <Row to="/settings/lock" icon="lock" label="App lock" value={lock ? 'On' : 'Off'} />
      </Group>

      <Group title="Your data">
        <Row
          to="/settings/sync"
          icon="cloud_sync"
          label="Sync"
          value={isAndroid ? (sync.fileName ? 'On' : 'Off') : 'Android only'}
        />
        <Row
          to="/settings/backup"
          icon="cloud_download"
          label="Backup and restore"
          value={isAutoBackupOn(backup) ? "Automatic" : undefined}
        />
        <Row to="/settings/csv" icon="table" label="Import and export" />
        <button
          type="button"
          onClick={() => setConfirmClear(true)}
          className="w-full flex min-h-[3.25rem] items-center gap-3 rounded-xl px-2 text-left text-danger hover:bg-danger-muted"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[22px]">delete_forever</span>
          <span className="text-[16px] font-medium">Clear all data</span>
        </button>
      </Group>
      <p className="text-muted text-[14px] px-1 -mt-3">
        {sync.fileName
          ? 'Your data is on this phone and synced through your sync file.'
          : isAutoBackupOn(backup)
          ? `Everything is stored on this device, with automatic backups in ${DOCUMENTS_FOLDER}.`
          : 'Everything is stored only on this device. Save a backup before changing phones.'}
      </p>
      <a
        href={PRIVACY_URL}
        target="_blank"
        rel="noreferrer"
        className="self-start px-1 py-2 text-brand text-[15px] font-semibold"
      >
        Privacy policy
      </a>

      <ConfirmDialog
        open={confirmClear}
        title="Clear all data?"
        description={`This permanently deletes every transaction, account, category, person and setting on this device. It can’t be undone.${sync.fileName ? ' Sync is turned off first, so your sync file stays as it is.' : ''}${isAutoBackupOn(backup) ? ` Backups already in ${DOCUMENTS_FOLDER} are kept.` : ''}`}
        confirmLabel="Clear all data"
        cancelLabel="Keep my data"
        loading={clearing}
        onConfirm={() => void clearDatabase()}
        onClose={() => {
          if (!clearing) setConfirmClear(false);
        }}
      />
    </div>
  );
}

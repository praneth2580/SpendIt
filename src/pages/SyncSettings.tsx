import { useState } from 'react';
import ConfirmDialog from '../components/ConfirmDialog';
import PageHeader from '../components/PageHeader';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { connectSync, disconnectSync, syncNow, useSyncStatus } from '../lib/sync';
import { getSyncAvailability } from '../lib/sync/googleAuth';
import { allowLeaving } from '../lib/appLock';

function dayAndTime(ms: number): string {
  return new Date(ms).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function SyncSettings() {
  const sync = useSyncStatus();
  const availability = getSyncAvailability();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);

  const run = async (task: () => Promise<unknown>) => {
    // Google's sign-in opens on top of the app.
    allowLeaving();
    setBusy(true);
    setProblem(null);
    try {
      await task();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Sync" back={{ to: '/settings', label: 'Back to settings' }} />

      <Card className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="material-symbols-outlined text-[28px] text-brand">
            {sync.connected ? 'cloud_done' : 'cloud_sync'}
          </span>
          <div className="min-w-0">
            <p className="text-fg text-[16px] font-semibold">Google Drive</p>
            <p className="text-muted text-[14px]">
              {!sync.connected
                ? 'Off'
                : sync.syncing
                  ? 'Syncing…'
                  : sync.lastAt
                    ? `Synced ${dayAndTime(sync.lastAt)}`
                    : 'On'}
            </p>
          </div>
        </div>
        <p className="text-muted text-[14px]">
          Keeps your transactions, accounts, categories, budgets, people and settings the same on
          every phone and browser you sign in on. Changes made on two devices are put together.
          Your data goes into a hidden folder only this app can see in your Google Drive.
        </p>

        {availability === 'unsupported' ? (
          <p className="text-muted text-[14px]">Sync works on Android and in the browser for now.</p>
        ) : availability === 'not-set-up' ? (
          <p className="text-muted text-[14px]">
            Google sign-in isn’t set up for this web version yet. Use the Android app to sync.
          </p>
        ) : !sync.connected ? (
          <Button disabled={busy} onClick={() => void run(connectSync)}>
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">add_to_drive</span>
            {busy ? 'Connecting…' : 'Connect Google Drive'}
          </Button>
        ) : (
          <div className="flex flex-col gap-2">
            {sync.error ? <p className="text-danger text-[14px]">{sync.error}</p> : null}
            {sync.needsSignIn ? (
              <Button disabled={busy} onClick={() => void run(() => syncNow({ interactive: true }))}>
                Sign in again
              </Button>
            ) : (
              <Button
                disabled={busy || sync.syncing}
                onClick={() => void run(() => syncNow({ interactive: true }))}
              >
                {busy ? 'Syncing…' : 'Sync now'}
              </Button>
            )}
            <Button variant="secondary" disabled={busy} onClick={() => setConfirmStop(true)}>
              Stop syncing
            </Button>
          </div>
        )}
        {problem ? <p className="text-danger text-[14px]">{problem}</p> : null}
      </Card>

      <p className="text-muted text-[14px] px-1 -mt-3">
        A new phone gets everything that’s in sync. Bank SMS settings stay on each phone.
      </p>

      <ConfirmDialog
        open={confirmStop}
        title="Stop syncing?"
        description="This device keeps its data but stops getting changes from your other devices. What’s in Google Drive stays there."
        confirmLabel="Stop syncing"
        cancelLabel="Keep syncing"
        loading={busy}
        onConfirm={() =>
          void run(disconnectSync).then(() => setConfirmStop(false))
        }
        onClose={() => {
          if (!busy) setConfirmStop(false);
        }}
      />
    </div>
  );
}

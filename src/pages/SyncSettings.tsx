import { useState } from 'react';
import ConfirmDialog from '../components/ConfirmDialog';
import PageHeader from '../components/PageHeader';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { isAndroid } from '../lib/capacitor';
import { linkSyncFile, syncNow, unlinkSyncFile, useCloudSyncStatus } from '../lib/cloudSync';

function dayAndTime(ms: number): string {
  return new Date(ms).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function SyncSettings() {
  const sync = useCloudSyncStatus();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);

  const run = async (task: () => Promise<unknown>) => {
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
            {sync.fileName ? 'cloud_done' : 'cloud_sync'}
          </span>
          <div className="min-w-0">
            <p className="text-fg text-[16px] font-semibold truncate">{sync.fileName ?? 'Sync between phones'}</p>
            <p className="text-muted text-[14px]">
              {!sync.fileName
                ? 'Off'
                : sync.syncing
                  ? 'Syncing…'
                  : sync.lastAt
                    ? `Synced ${dayAndTime(sync.lastAt)}`
                    : 'On'}
            </p>
          </div>
        </div>

        {!isAndroid ? (
          <p className="text-muted text-[15px]">
            Sync works in the Android app. Here, move data with a backup file instead.
          </p>
        ) : sync.fileName ? (
          <>
            <p className="text-muted text-[15px]">
              Every phone with this file keeps the same transactions, accounts, categories, budgets,
              people, goals, loans, rules and settings. Changes go both ways, a few seconds after you
              make them and whenever you open the app. Google Drive moves the file between phones.
            </p>
            {sync.error ? <p role="alert" className="text-danger text-[15px]">{sync.error}</p> : null}
            {sync.accessLost ? (
              <Button disabled={busy} onClick={() => void run(() => linkSyncFile('open'))}>
                Choose the sync file again
              </Button>
            ) : (
              <Button disabled={busy || sync.syncing} onClick={() => void run(syncNow)}>
                {busy ? 'Syncing…' : 'Sync now'}
              </Button>
            )}
            <Button variant="secondary" disabled={busy} onClick={() => setConfirmStop(true)}>
              Stop syncing
            </Button>
          </>
        ) : (
          <>
            <p className="text-muted text-[15px]">
              Keep your phones the same through one file in your Google Drive. No sign-in or extra
              app: Android’s file picker saves it in Drive, and the Drive app carries it between
              phones.
            </p>
            <div className="flex flex-col gap-2">
              <Button disabled={busy} onClick={() => void run(() => linkSyncFile('create'))}>
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">add_to_drive</span>
                {busy ? 'Setting up…' : 'Create sync file'}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => void run(() => linkSyncFile('open'))}>
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">folder_open</span>
                Join with an existing sync file
              </Button>
            </div>
          </>
        )}
        {problem ? <p role="alert" className="text-danger text-[15px]">{problem}</p> : null}
      </Card>

      {isAndroid && !sync.fileName ? (
        <Card>
          <h2 className="text-h2 font-semibold text-fg mb-2">How to set it up</h2>
          <ol className="list-decimal pl-5 flex flex-col gap-2 text-[15px] text-fg">
            <li>
              On your first phone, tap <span className="font-medium">Create sync file</span>. In the
              picker, open the menu (☰), choose <span className="font-medium">Drive</span>, pick a
              folder and tap <span className="font-medium">Save</span>.
            </li>
            <li>
              On every other phone, tap <span className="font-medium">Join with an existing sync
              file</span>, open Drive the same way and choose{' '}
              <span className="font-medium">SpendIt sync.json</span>. Its data joins in.
            </li>
            <li>That’s all. Each phone keeps syncing by itself.</li>
          </ol>
          <p className="text-muted text-[13px] mt-3">
            The Google Drive app must be installed and signed in on each phone. OneDrive, Dropbox and
            other apps that show up in the picker work too. A new phone with nothing in it yet simply
            takes everything from the file, so joining also restores your data after reinstalling.
          </p>
        </Card>
      ) : null}

      <p className="text-muted text-[14px] px-1 -mt-3">
        Receipt photos and bank text settings stay on each phone. Automatic backups keep running
        either way.
      </p>

      <ConfirmDialog
        open={confirmStop}
        title="Stop syncing?"
        description="This phone keeps its data but stops sharing changes with your other phones. The sync file stays in your Drive."
        confirmLabel="Stop syncing"
        cancelLabel="Keep syncing"
        loading={busy}
        onConfirm={() => void run(unlinkSyncFile).then(() => setConfirmStop(false))}
        onClose={() => {
          if (!busy) setConfirmStop(false);
        }}
      />
    </div>
  );
}

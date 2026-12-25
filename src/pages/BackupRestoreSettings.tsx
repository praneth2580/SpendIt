import { useState } from 'react';
import PageHeader from '../components/PageHeader';
import RestoreBackup from '../components/RestoreBackup';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import {
  backUpNow,
  chooseBackupFolder,
  DOCUMENTS_FOLDER,
  isAutoBackupOn,
  LATEST_FILE,
  saveBackupFile,
  stopAutoBackup,
  turnOnAutoBackup,
  useBackupStatus,
  useDocumentsFolder,
} from '../lib/backup';
import { isAndroid } from '../lib/capacitor';

function dayAndTime(ms: number): string {
  return new Date(ms).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function BackupRestoreSettings() {
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const backup = useBackupStatus();
  const autoOn = isAutoBackupOn(backup);
  const where = backup.folder ?? DOCUMENTS_FOLDER;

  const run = async (task: () => Promise<unknown>, problem: string) => {
    setBusy(true);
    setSaveError(null);
    try {
      await task();
    } catch {
      setSaveError(problem);
    } finally {
      setBusy(false);
    }
  };
  const chooseFolder = () =>
    run(chooseBackupFolder, 'SpendIt can’t save to that folder. Choose another one.');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Backup and restore" back={{ to: '/settings', label: 'Back to settings' }} />

      {isAndroid ? (
        <Card>
          <h2 className="text-h2 font-semibold text-fg mb-1">Automatic backup</h2>
          {autoOn ? (
            <>
              <p className="text-muted text-[15px] mb-4">
                SpendIt saves everything to <span className="text-fg font-medium">{where}</span>:{' '}
                <span className="text-fg font-medium">{LATEST_FILE}</span> is updated within an hour of
                any change, and a dated copy is added each day, keeping the last 10. The files{' '}
                <span className="text-fg font-medium">stay on your phone even if you uninstall
                SpendIt</span>, so you can restore them after installing it again.
              </p>
              {backup.needsPermission ? (
                <p role="alert" className="text-danger text-[15px] mb-4">
                  Your phone needs you to allow SpendIt to save files before backups can start.
                </p>
              ) : backup.failed ? (
                <p role="alert" className="text-danger text-[15px] mb-4">
                  The last backup didn’t save.{backup.folder ? ' Choose the folder again.' : ' Try again.'}
                </p>
              ) : null}
              <div className="flex flex-col gap-2">
                {backup.needsPermission ? (
                  <Button fullWidth disabled={busy} onClick={() => void run(turnOnAutoBackup, 'Backups couldn’t start.')}>
                    Allow saving files
                  </Button>
                ) : backup.failed && backup.folder ? (
                  <Button fullWidth disabled={busy} onClick={() => void chooseFolder()}>
                    Choose folder
                  </Button>
                ) : (
                  <Button fullWidth disabled={busy} onClick={() => void run(backUpNow, 'The backup didn’t save.')}>
                    {busy ? 'Backing up…' : 'Back up now'}
                  </Button>
                )}
                <div className="grid grid-cols-2 gap-2">
                  {backup.folder ? (
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void run(useDocumentsFolder, 'Could not switch folders.')}
                    >
                      Use {DOCUMENTS_FOLDER}
                    </Button>
                  ) : (
                    <Button variant="secondary" disabled={busy} onClick={() => void chooseFolder()}>
                      Use another folder
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void run(stopAutoBackup, 'Could not turn off backups.')}
                  >
                    Turn off
                  </Button>
                </div>
              </div>
              <p className="text-muted text-[13px] mt-3">
                The files aren’t locked: apps allowed to read your files can open them.
              </p>
            </>
          ) : (
            <>
              <p className="text-muted text-[15px] mb-4">
                Off. Turn it on and SpendIt keeps copies in {DOCUMENTS_FOLDER}, which stay on the phone
                even if the app is uninstalled.
              </p>
              <Button fullWidth disabled={busy} onClick={() => void run(turnOnAutoBackup, 'Backups couldn’t start.')}>
                Turn on
              </Button>
            </>
          )}
        </Card>
      ) : null}

      {isAndroid ? (
        <Card>
          <h2 className="text-h2 font-semibold text-fg mb-1">Keep a copy in Google Drive</h2>
          <p className="text-muted text-[15px] mb-4">
            Backups on the phone are lost with the phone. Turn on Sync and your data is also kept
            in a file in your Google Drive, ready for a new phone.
          </p>
          <Button fullWidth variant="secondary" to="/settings/sync">
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">cloud_sync</span>
            Set up sync
          </Button>
        </Card>
      ) : null}

      <Card>
        <h2 className="text-h2 font-semibold text-fg mb-1">Save a backup file</h2>
        <p className="text-muted text-[15px] mb-4">
          Everything in SpendIt in one file: transactions, accounts, categories, budgets, people,
          goals, loans, recurring payments, rules, settings and receipt photos. Keep it somewhere
          safe, such as your Drive or email, or use it to move to a new phone.
        </p>
        <Button
          fullWidth
          variant={isAndroid ? 'secondary' : 'primary'}
          disabled={busy}
          onClick={() => void run(saveBackupFile, 'Could not save the file. Try another folder.')}
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">download</span>
          Save backup file
        </Button>
      </Card>

      {saveError ? <p role="alert" className="text-danger text-[15px] px-1">{saveError}</p> : null}
      {backup.lastAt ? (
        <p className="text-muted text-[15px] px-1 -mt-3">Last backup: {dayAndTime(backup.lastAt)}</p>
      ) : null}

      <Card>
        <h2 className="text-h2 font-semibold text-fg mb-1">Restore</h2>
        <p className="text-muted text-[14px] mb-4">
          Pick a backup file{isAndroid ? `; the picker starts in ${DOCUMENTS_FOLDER}` : ''}. Restoring{' '}
          <span className="text-fg font-semibold">replaces everything</span> on this device.
        </p>
        <RestoreBackup variant="secondary" />
      </Card>
    </div>
  );
}

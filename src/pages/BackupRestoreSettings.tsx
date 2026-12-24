import { useMemo, useState } from 'react';
import PageHeader from '../components/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  backUpNow,
  chooseBackupFolder,
  saveBackupFile,
  stopAutoBackup,
  useBackupStatus,
} from '../lib/backup';
import { isAndroid } from '../lib/capacitor';
import { isValidBackup, restoreFullDatabase } from '../lib/db';
import { useAppDispatch } from '../store/hooks';
import { hydrateApp } from '../store/appSlice';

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
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const backup = useBackupStatus();

  const [file, setFile] = useState<File | null>(null);
  const [fileText, setFileText] = useState<string>('');
  const [showConfirmRestore, setShowConfirmRestore] = useState(false);

  const parsed = useMemo(() => {
    if (!fileText) return null;
    try {
      const value: unknown = JSON.parse(fileText);
      return isValidBackup(value) ? value : null;
    } catch {
      return null;
    }
  }, [fileText]);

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
  const saveFile = () =>
    run(saveBackupFile, 'Could not save the file. Try another folder.');
  const chooseFolder = () =>
    run(chooseBackupFolder, 'SpendIt can’t save to that folder. Choose another one.');

  const pickFile = async (f: File | null) => {
    setFile(f);
    setError(null);
    setFileText('');
    if (!f) return;
    try {
      setFileText(await f.text());
    } catch {
      setError('Could not read file.');
    }
  };

  const doRestore = async () => {
    if (!parsed) return;
    setBusy(true);
    setError(null);
    try {
      await restoreFullDatabase(parsed);
      await dispatch(hydrateApp()).unwrap();
      setShowConfirmRestore(false);
      setFile(null);
      setFileText('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Backup and restore" back={{ to: '/settings', label: 'Back to settings' }} />

      {isAndroid ? (
        <Card>
          <h2 className="text-h2 font-semibold text-fg mb-1">Automatic backup</h2>
          {backup.folder ? (
            <>
              <p className="text-muted text-[15px] mb-4">
                Saves to <span className="text-fg font-medium">{backup.folder}</span> when you open
                the app, once a week. The last 8 backups are kept.
              </p>
              {backup.failed ? (
                <p role="alert" className="text-danger text-[15px] mb-4">
                  The last backup didn’t save. Choose the folder again.
                </p>
              ) : null}
              <div className="flex flex-col gap-2">
                <Button
                  fullWidth
                  disabled={busy}
                  onClick={() =>
                    void (backup.failed ? chooseFolder() : run(backUpNow, 'The backup didn’t save.'))
                  }
                >
                  {backup.failed ? 'Choose folder' : 'Back up now'}
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" disabled={busy} onClick={() => void chooseFolder()}>
                    Change folder
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void run(stopAutoBackup, 'Could not turn off backups.')}
                  >
                    Turn off
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="text-muted text-[15px] mb-4">
                Choose a folder and SpendIt saves a copy there every week. Make a new folder if your
                phone doesn’t allow the one you pick. The files aren’t locked, so choose somewhere
                private.
              </p>
              <Button fullWidth disabled={busy} onClick={() => void chooseFolder()}>
                Choose folder
              </Button>
            </>
          )}
        </Card>
      ) : null}

      <Card>
        <h2 className="text-h2 font-semibold text-fg mb-1">
          {isAndroid ? 'Save a copy' : 'Backup'}
        </h2>
        <p className="text-muted text-[15px] mb-4">
          Saves everything in SpendIt to one file you can restore later, such as on a new phone.
        </p>
        <Button
          fullWidth
          variant={isAndroid ? 'secondary' : 'primary'}
          disabled={busy}
          onClick={() => void saveFile()}
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">download</span>
          Save backup
        </Button>
      </Card>

      {saveError ? <p role="alert" className="text-danger text-[15px] px-1">{saveError}</p> : null}
      {backup.lastAt ? (
        <p className="text-muted text-[15px] px-1">Last backup: {dayAndTime(backup.lastAt)}</p>
      ) : null}

      <Card>
        <h2 className="text-h2 font-semibold text-fg mb-1">Restore</h2>
        <p className="text-muted text-[14px] mb-4">
          Restoring will <span className="text-fg font-semibold">replace everything</span> in your
          local database on this device.
        </p>

        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => void pickFile(e.target.files?.[0] ?? null)}
          className="block w-full text-[14px] text-muted file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border file:border-border file:bg-surface-2 file:text-fg file:font-medium hover:file:bg-elevated"
        />

        {file ? (
          <p className="text-subtle text-[13px] mt-2">
            Selected: <span className="text-fg">{file.name}</span>
          </p>
        ) : null}

        {parsed ? (
          <div className="mt-4 rounded-2xl border border-border bg-surface-2 p-4">
            <p className="text-fg font-semibold">Backup detected</p>
            <p className="text-muted text-[14px] mt-2">
              Saved <span className="text-fg">{dayAndTime(Date.parse(parsed.exportedAt))}</span>, with{' '}
              {parsed.data.transactions.length} transactions
            </p>
            <Button
              variant="danger"
              className="mt-4"
              fullWidth
              disabled={busy}
              onClick={() => setShowConfirmRestore(true)}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">restore</span>
              Restore (replace all)
            </Button>
          </div>
        ) : fileText ? (
          <p className="text-danger text-[13px] mt-3">This file isn’t a valid SpendIt backup.</p>
        ) : null}

        {error ? <p className="text-danger text-[13px] mt-3">{error}</p> : null}
      </Card>

      <ConfirmDialog
        open={showConfirmRestore}
        title="Restore backup and replace all data?"
        description="This will wipe your current local database and replace it with the backup contents. This cannot be undone."
        confirmLabel="Restore"
        cancelLabel="Cancel"
        loading={busy}
        onConfirm={() => void doRestore()}
        onClose={() => {
          if (!busy) setShowConfirmRestore(false);
        }}
      />
    </div>
  );
}


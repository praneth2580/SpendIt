import { useRef, useState } from 'react';
import { pickBackup, type PickedBackup } from '../lib/backup';
import { markRestored } from '../lib/cloudSync';
import { loadSyncClock, restoreFullDatabase } from '../lib/db';
import { hydrateApp } from '../store/appSlice';
import { useAppDispatch } from '../store/hooks';
import ConfirmDialog from './ConfirmDialog';
import Button from './ui/Button';

function dayAndTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

type RestoreBackupProps = {
  label?: string;
  variant?: 'primary' | 'secondary' | 'danger';
  /** After everything was replaced */
  onRestored?: () => void;
};

/** Picks a backup file, shows what is in it, and replaces everything after a confirmation. */
export default function RestoreBackup({ label = 'Choose backup file', variant = 'primary', onRestored }: RestoreBackupProps) {
  const dispatch = useAppDispatch();
  const input = useRef<HTMLInputElement>(null);
  const waiting = useRef<((file: File | null) => void) | null>(null);
  const [picked, setPicked] = useState<PickedBackup | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Browsers only open their file picker from a field.
  const pickOnWeb = () =>
    new Promise<File | null>((resolve) => {
      waiting.current = resolve;
      input.current?.click();
    });

  const choose = async () => {
    setError(null);
    try {
      setPicked(await pickBackup(pickOnWeb));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that file.');
    }
  };

  const restore = async () => {
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      const before = await loadSyncClock();
      await restoreFullDatabase(picked.backup);
      await dispatch(hydrateApp()).unwrap();
      // With sync on, the restored data goes to the other phones instead of being overwritten.
      await markRestored(before);
      setPicked(null);
      onRestored?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  };

  const data = picked?.backup.data;
  const photos = data?.receipts?.length ?? 0;

  return (
    <>
      <Button fullWidth variant={variant} disabled={busy} onClick={() => void choose()}>
        <span aria-hidden="true" className="material-symbols-outlined text-[18px]">restore</span>
        {label}
      </Button>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          waiting.current?.(event.target.files?.[0] ?? null);
          waiting.current = null;
          event.target.value = '';
        }}
      />
      {error ? <p role="alert" className="text-danger text-[14px] mt-2">{error}</p> : null}

      <ConfirmDialog
        open={picked !== null}
        title="Restore this backup?"
        description={
          picked && data
            ? `${picked.name}, saved ${dayAndTime(picked.backup.exportedAt)}: ${data.transactions.length} transactions, ${data.accounts.length} accounts${
                photos ? `, ${photos} receipt photos` : ''
              }. Everything now on this device is replaced by it.`
            : ''
        }
        confirmLabel="Restore"
        cancelLabel="Cancel"
        loading={busy}
        onConfirm={() => void restore()}
        onClose={() => {
          if (!busy) setPicked(null);
        }}
      />
    </>
  );
}

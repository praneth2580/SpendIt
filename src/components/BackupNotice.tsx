import { Link } from 'react-router-dom';
import { getBackupProblem, snoozeBackupReminder, useBackupStatus } from '../lib/backup';
import { useAppSelector } from '../store/hooks';
import Card from './ui/Card';

const TEXT = {
  failed: {
    title: 'Backups have stopped',
    detail: 'SpendIt can’t write to your backup folder. It may have been moved or deleted.',
    action: 'Fix it',
    snoozeDays: 3,
  },
  never: {
    title: 'Your data has no backup',
    detail: 'It’s only on this device. If the device is lost, so is your history.',
    action: 'Set up backup',
    snoozeDays: 14,
  },
  old: {
    title: 'Your last backup is over a month old',
    detail: 'Anything you added since then is only on this device.',
    action: 'Back up',
    snoozeDays: 14,
  },
} as const;

/** Warns on Home when data could be lost. */
export default function BackupNotice() {
  const status = useBackupStatus();
  const transactions = useAppSelector((state) => state.app.transactions);
  const problem = getBackupProblem(status, transactions);
  if (!problem) return null;
  const { title, detail, action, snoozeDays } = TEXT[problem];

  return (
    <Card>
      <h2 className="text-fg text-[16px] font-semibold">{title}</h2>
      <p className="text-muted text-[15px] mt-1">{detail}</p>
      <div className="-mb-2 -ml-3 mt-1 flex text-[15px] font-semibold">
        <Link to="/settings/backup" className="flex h-11 items-center px-3 text-brand">
          {action}
        </Link>
        <button
          type="button"
          onClick={() => snoozeBackupReminder(snoozeDays)}
          className="h-11 px-3 text-muted"
        >
          Later
        </button>
      </div>
    </Card>
  );
}

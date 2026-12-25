import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DOCUMENTS_FOLDER } from '../lib/backup';
import { isAndroid } from '../lib/capacitor';
import { useAppSelector } from '../store/hooks';
import RestoreBackup from './RestoreBackup';
import Card from './ui/Card';

const KEY = 'spendt:restore-offer-dismissed';

function dismissed(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * On a fresh install, offers to bring back a backup. Backups in Documents/SpendIt survive an
 * uninstall, but a new install can't see them until the person picks one.
 */
export default function RestorePrompt() {
  const navigate = useNavigate();
  const transactions = useAppSelector((state) => state.app.transactions);
  const [hidden, setHidden] = useState(dismissed);
  if (hidden || transactions.length > 0) return null;

  const hide = () => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      // Shown again next time.
    }
    setHidden(true);
  };

  return (
    <Card>
      <h2 className="text-fg text-[16px] font-semibold">Used SpendIt before?</h2>
      <p className="text-muted text-[15px] mt-1 mb-3">
        {isAndroid
          ? `If you synced, join your sync file and everything comes back. Or restore a backup: automatic ones are in ${DOCUMENTS_FOLDER} on this phone, even after reinstalling.`
          : 'Restore a backup file to get everything back.'}
      </p>
      {isAndroid ? (
        <button
          type="button"
          onClick={() => navigate('/settings/sync')}
          className="mb-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand text-[15px] font-semibold text-brand-fg"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">cloud_sync</span>
          Join my sync file
        </button>
      ) : null}
      <RestoreBackup label="Restore a backup" variant={isAndroid ? 'secondary' : 'primary'} onRestored={hide} />
      <button type="button" onClick={hide} className="mt-1 -mb-2 h-11 w-full text-[15px] font-semibold text-muted">
        I’m new here
      </button>
    </Card>
  );
}

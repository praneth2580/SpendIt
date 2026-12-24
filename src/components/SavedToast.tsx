import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { onSaved, type SavedDetail } from '../lib/savedToast';
import { deleteTransaction } from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';

const VISIBLE_MS = 6000;

/** Confirms a new transaction and lets it be undone. */
export default function SavedToast() {
  const dispatch = useAppDispatch();
  const { pathname } = useLocation();
  const [saved, setSaved] = useState<SavedDetail | null>(null);
  const exists = useAppSelector((s) => s.app.transactions.some((t) => t.id === saved?.id));

  useEffect(() => onSaved(setSaved), []);
  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(null), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [saved]);

  // Its own delete button and save bar are on the edit screen.
  const visible = saved && exists && !/^\/transactions\/./.test(pathname);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md md:bottom-6"
    >
      {visible ? (
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl bg-fg py-1.5 pl-4 pr-1.5 text-app">
          <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{saved.message}</span>
          <button
            type="button"
            onClick={() => {
              if (saved.action) saved.action.run();
              else void dispatch(deleteTransaction(saved.id));
              setSaved(null);
            }}
            className="h-10 shrink-0 rounded-lg px-3 text-[15px] font-semibold underline underline-offset-4"
          >
            {saved.action?.label ?? 'Undo'}
          </button>
        </div>
      ) : null}
    </div>
  );
}

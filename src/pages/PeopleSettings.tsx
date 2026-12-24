import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import BottomSheet from '../components/BottomSheet';
import ConfirmDialog from '../components/ConfirmDialog';
import PersonForm from '../components/PersonForm';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { removePerson } from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import type { Person } from '../store/types';

export default function PeopleSettings() {
  const dispatch = useAppDispatch();
  const { people, transactions } = useAppSelector((state) => state.app);
  const [editing, setEditing] = useState<Person | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Person | null>(null);
  const [busy, setBusy] = useState(false);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.personId) map.set(tx.personId, (map.get(tx.personId) ?? 0) + 1);
    }
    return map;
  }, [transactions]);

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await dispatch(removePerson(deleting.id)).unwrap();
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  const deletingCount = deleting ? (counts.get(deleting.id) ?? 0) : 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Link
          to="/settings"
          className="h-10 w-10 rounded-2xl border border-border bg-surface-2 hover:bg-elevated transition-colors flex items-center justify-center shrink-0"
          aria-label="Back to settings"
        >
          <span className="material-symbols-outlined text-muted">arrow_back</span>
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="page-title truncate">People</h1>
          <p className="text-muted text-[13px] mt-0.5">Who sends you money and who you pay.</p>
        </div>
        <Button size="sm" onClick={() => setEditing('new')}>
          <span className="material-symbols-outlined text-[18px]">add</span>
          Add
        </Button>
      </div>

      <Card>
        {people.length === 0 ? (
          <p className="text-muted text-[13px]">
            No people yet. Add them here or while entering a transaction.
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {people.map((person) => {
              const count = counts.get(person.id) ?? 0;
              return (
                <li key={person.id} className="flex items-center gap-2 py-2">
                  <Link to={`/transactions?person=${person.id}`} className="min-w-0 flex-1">
                    <span className="block text-fg font-medium truncate">{person.name}</span>
                    <span className="block text-muted text-[12px] truncate">
                      {count} {count === 1 ? 'transaction' : 'transactions'}
                      {person.aliases?.length ? ` · ${person.aliases.join(', ')}` : ''}
                    </span>
                  </Link>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditing(person)}
                  >
                    Edit
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setDeleting(person)}>
                    Delete
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <BottomSheet
        open={editing != null}
        title={editing === 'new' ? 'New person' : 'Edit person'}
        onClose={() => setEditing(null)}
      >
        <PersonForm
          person={editing === 'new' || editing == null ? undefined : editing}
          onSaved={() => setEditing(null)}
          onCancel={() => setEditing(null)}
        />
      </BottomSheet>

      <ConfirmDialog
        open={deleting != null}
        title={`Delete ${deleting?.name ?? 'person'}?`}
        description={
          deletingCount > 0
            ? `${deletingCount} ${deletingCount === 1 ? 'transaction stays' : 'transactions stay'} but will no longer show this name.`
            : 'No transactions use this person.'
        }
        confirmLabel="Delete"
        cancelLabel="Keep"
        loading={busy}
        onConfirm={() => void confirmDelete()}
        onClose={() => {
          if (!busy) setDeleting(null);
        }}
      />
    </div>
  );
}

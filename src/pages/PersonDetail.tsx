import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import BottomSheet from '../components/BottomSheet';
import ConfirmDialog from '../components/ConfirmDialog';
import TransactionRow from '../components/TransactionRow';
import PageHeader from '../components/PageHeader';
import PersonForm from '../components/PersonForm';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { useTransactionRow } from '../hooks/useTransactionRow';
import { formatCurrency } from '../lib/format';
import { getPersonTotals } from '../lib/people';
import { removePerson } from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';

const RECENT = 20;

export default function PersonDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { people, transactions, settings } = useAppSelector(
    (state) => state.app,
  );
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const person = people.find((p) => p.id === id);
  const history = useMemo(() => transactions.filter((t) => t.personId === id), [transactions, id]);
  const totals = useMemo(() => getPersonTotals(history).get(id ?? ''), [history, id]);
  const rowProps = useTransactionRow();
  const currency = settings.currency;

  if (!person) {
    return (
      <Card padding="lg" className="text-center">
        <p className="text-fg font-semibold">Person not found</p>
        <p className="text-muted text-[14px] mt-2">They may have been deleted.</p>
        <Button to="/people" className="mt-4">
          View all people
        </Button>
      </Card>
    );
  }

  const deletePerson = async () => {
    setBusy(true);
    try {
      await dispatch(removePerson(person.id)).unwrap();
      navigate('/people', { replace: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={person.name}
        back={{ to: '/people', label: 'Back to people' }}
        actions={
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            Edit
          </Button>
        }
      />
      {person.aliases?.length ? (
        <p className="text-muted text-[15px] -mt-3">Also {person.aliases.join(', ')}</p>
      ) : null}

      <Card padding="md">
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-muted text-[15px]">You received</dt>
            <dd className="text-success text-h1 font-semibold tabular-nums mt-1">
              {formatCurrency(totals?.received ?? 0, currency)}
            </dd>
          </div>
          <div>
            <dt className="text-muted text-[15px]">You paid</dt>
            <dd className="text-fg text-h1 font-semibold tabular-nums mt-1">
              {formatCurrency(totals?.paid ?? 0, currency)}
            </dd>
          </div>
        </dl>
        <div className="flex gap-2 mt-4">
          <Button variant="secondary" fullWidth to={`/add?type=income&personId=${person.id}`}>
            Add received
          </Button>
          <Button variant="secondary" fullWidth to={`/add?type=expense&personId=${person.id}`}>
            Add paid
          </Button>
        </div>
      </Card>

      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between px-4 pt-4 pb-1">
          <h2 className="text-h2 font-semibold text-fg">Transactions</h2>
          {history.length > RECENT ? (
            <Link
              to={`/transactions?person=${person.id}`}
              className="text-brand text-[14px] font-medium hover:underline"
            >
              See all {history.length}
            </Link>
          ) : null}
        </div>
        {history.length === 0 ? (
          <p className="text-muted text-[14px] px-4 pt-1 pb-5">
            Nothing yet. Add one above, or pick {person.name} when editing a transaction.
          </p>
        ) : (
          <div className="px-2 pb-2">
            {history.slice(0, RECENT).map((tx) => (
              <TransactionRow key={tx.id} {...rowProps(tx)} person={undefined} />
            ))}
          </div>
        )}
      </Card>

      <Button variant="danger" fullWidth onClick={() => setConfirming(true)}>
        Delete person
      </Button>

      <BottomSheet open={editing} title="Edit person" onClose={() => setEditing(false)}>
        <PersonForm
          person={person}
          onSaved={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      </BottomSheet>

      <ConfirmDialog
        open={confirming}
        title={`Delete ${person.name}?`}
        description={
          history.length > 0
            ? `${history.length} ${history.length === 1 ? 'transaction stays' : 'transactions stay'} but will no longer show this name.`
            : 'No transactions use this person.'
        }
        confirmLabel="Delete"
        cancelLabel="Keep"
        loading={busy}
        onConfirm={() => void deletePerson()}
        onClose={() => {
          if (!busy) setConfirming(false);
        }}
      />
    </div>
  );
}

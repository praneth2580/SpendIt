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
import { formatCurrency, formatTransactionDate } from '../lib/format';
import SettleSheet from '../components/SettleSheet';
import { buildReminder, getDebt } from '../lib/debts';
import { getPersonTotals, involvesPerson } from '../lib/people';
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
  const [settling, setSettling] = useState(false);
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);

  const person = people.find((p) => p.id === id);
  const history = useMemo(() => transactions.filter((t) => id && involvesPerson(t, id)), [transactions, id]);
  const totals = useMemo(() => getPersonTotals(history).get(id ?? ''), [history, id]);
  const debt = useMemo(() => getDebt(transactions, id ?? ''), [transactions, id]);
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

  const money = (value: number) => formatCurrency(value, currency);
  const reminder = buildReminder(person, debt, currency);
  const openItems = [
    ...debt.theyOwe.map((item) => ({ ...item, label: 'owes you' })),
    ...debt.youOwe.map((item) => ({ ...item, label: 'you owe' })),
  ];
  const copyReminder = async () => {
    try {
      await navigator.clipboard.writeText(reminder);
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  };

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

      {openItems.length > 0 ? (
        <Card padding="md">
          <h2 className="text-fg text-h1 font-semibold tabular-nums">
            {debt.balance > 0
              ? `${person.name} owes you ${money(debt.balance)}`
              : debt.balance < 0
                ? `You owe ${person.name} ${money(-debt.balance)}`
                : 'You owe each other the same'}
          </h2>
          <ul className="mt-3 flex flex-col">
            {openItems.map(({ tx, amount, label }) => (
              <li key={`${label}${tx.id}`}>
                <Link
                  to={`/transactions/${tx.id}`}
                  className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-2 hover:bg-surface-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-fg text-[16px]">{tx.merchant}</span>
                    <span className="block text-muted text-[14px]">
                      {formatTransactionDate(tx.createdAt)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-fg text-[16px] font-semibold tabular-nums">
                      {money(amount)}
                    </span>
                    <span className="block text-muted text-[14px]">{label}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Button fullWidth className="mt-3" onClick={() => setSettling(true)}>
            Settle up
          </Button>
          {debt.balance > 0 ? (
            <div className="mt-4 border-t border-border pt-4">
              <p className="whitespace-pre-line break-words rounded-xl bg-[var(--input-bg)] px-4 py-3 text-fg text-[15px]">
                {reminder}
              </p>
              <div className="mt-2 flex gap-2">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(reminder)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-border bg-surface-2 px-4 text-[15px] font-semibold text-fg"
                >
                  Send on WhatsApp
                </a>
                <Button variant="secondary" onClick={() => void copyReminder()}>
                  {copied === 'yes' ? 'Copied' : 'Copy'}
                </Button>
              </div>
              {copied === 'failed' ? (
                <p role="alert" className="mt-2 text-danger text-[14px]">
                  Copying isn’t allowed here. Select the text above instead.
                </p>
              ) : null}
            </div>
          ) : null}
        </Card>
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

      <BottomSheet
        open={settling}
        title={`Settle up with ${person.name}`}
        onClose={() => setSettling(false)}
      >
        <SettleSheet person={person} debt={debt} onDone={() => setSettling(false)} />
      </BottomSheet>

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
            ? `${history.length} ${history.length === 1 ? 'transaction stays' : 'transactions stay'} but will no longer show this name.${
                openItems.length > 0 ? ' What you owe each other is forgotten.' : ''
              }`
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

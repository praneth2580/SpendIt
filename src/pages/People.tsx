import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import BottomSheet from '../components/BottomSheet';
import PageHeader from '../components/PageHeader';
import PersonAvatar from '../components/PersonAvatar';
import PersonForm from '../components/PersonForm';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { formatCurrency } from '../lib/format';
import { getDebts } from '../lib/debts';
import { getPersonTotals, personMatchesQuery } from '../lib/people';
import { useAppSelector } from '../store/hooks';

const SEARCH_FROM = 6;

export default function People() {
  const { people, transactions, settings } = useAppSelector((state) => state.app);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');

  const totals = useMemo(() => getPersonTotals(transactions), [transactions]);
  const debts = useMemo(() => getDebts(transactions), [transactions]);
  const visible = query.trim() ? people.filter((p) => personMatchesQuery(p, query)) : people;
  const money = (amount: number) =>
    formatCurrency(amount, settings.currency, { maximumFractionDigits: 0 });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="People"
        actions={
          people.length > 0 ? (
            <Button size="sm" onClick={() => setAdding(true)}>
              Add person
            </Button>
          ) : null
        }
      />

      {people.length >= SEARCH_FROM ? (
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by any name"
          aria-label="Search people"
          className="input-field !bg-surface"
        />
      ) : null}

      <Card padding="none" className="overflow-hidden">
        {people.length === 0 ? (
          <div className="flex flex-col items-center text-center px-6 py-10">
            <span aria-hidden="true" className="material-symbols-outlined text-[32px] text-brand">group</span>
            <p className="text-fg font-semibold mt-3">Add the people you share money with</p>
            <p className="text-muted text-[14px] mt-1 max-w-[280px]">
              Then pick them on a transaction to see what you paid and what came back.
            </p>
            <Button className="mt-5" onClick={() => setAdding(true)}>
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">person_add</span>
              Add person
            </Button>
          </div>
        ) : visible.length === 0 ? (
          <p className="text-muted text-[14px] text-center px-6 py-8">
            No one matches “{query.trim()}”.
          </p>
        ) : (
          <ul className="p-2">
            {visible.map((person) => {
              const total = totals.get(person.id);
              const balance = debts.get(person.id)?.balance ?? 0;
              return (
                <li key={person.id}>
                  <Link
                    to={`/people/${person.id}`}
                    className="flex items-center gap-3 px-2 py-3 rounded-2xl hover:bg-surface-2 transition-colors"
                  >
                    <PersonAvatar name={person.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-fg text-[16px] font-medium truncate">{person.name}</span>
                      <span className="block text-muted text-[14px] truncate">
                        {person.aliases?.length
                          ? person.aliases.join(', ')
                          : total
                            ? `${total.count} ${total.count === 1 ? 'transaction' : 'transactions'}`
                            : 'No transactions yet'}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-[15px] font-medium tabular-nums">
                      {balance !== 0 ? (
                        <span className={balance > 0 ? 'text-success' : 'text-fg'}>
                          {balance > 0 ? 'Owes you' : 'You owe'} {money(Math.abs(balance))}
                        </span>
                      ) : null}
                      {balance === 0 && total && total.received > 0 ? (
                        <span className="block text-success">Received {money(total.received)}</span>
                      ) : null}
                      {balance === 0 && total && total.paid > 0 ? (
                        <span className="block text-fg">Paid {money(total.paid)}</span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <BottomSheet open={adding} title="Add person" onClose={() => setAdding(false)}>
        <PersonForm onSaved={() => setAdding(false)} onCancel={() => setAdding(false)} />
      </BottomSheet>
    </div>
  );
}

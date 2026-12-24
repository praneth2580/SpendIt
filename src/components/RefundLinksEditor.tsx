import { useMemo, useState } from 'react';
import clsx from 'clsx';
import type { RefundKind } from '../store/types';
import { useAppSelector } from '../store/hooks';
import { formatCurrency, formatTransactionDate } from '../lib/format';
import { personMatchesQuery } from '../lib/people';
import {
  getNetExpense,
  getRefundedByExpense,
  type RefundLinkDraft,
  type ResolvedRefund,
} from '../lib/refunds';
import BottomSheet from './BottomSheet';
import Button from './ui/Button';

const MAX_RESULTS = 50;

type RefundLinksEditorProps = {
  drafts: RefundLinkDraft[];
  resolved: ResolvedRefund;
  onChange: (drafts: RefundLinkDraft[]) => void;
  kind: RefundKind;
  onKindChange: (kind: RefundKind) => void;
  /** Set when editing a saved refund */
  refundId?: string;
};

export default function RefundLinksEditor({
  drafts,
  resolved,
  onChange,
  kind,
  onKindChange,
  refundId,
}: RefundLinksEditorProps) {
  const { transactions, people, settings } = useAppSelector((state) => state.app);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const currency = settings.currency;

  const candidates = useMemo(() => {
    if (!open) return [];
    const refunded = getRefundedByExpense(transactions, refundId);
    const linkedIds = new Set(drafts.map((d) => d.transactionId));
    const peopleById = new Map(people.map((p) => [p.id, p]));
    const q = query.trim().toLowerCase();
    const amountQuery = q.replace(/[,\s]/g, '');

    return transactions
      .filter((tx) => tx.type === 'expense' && !linkedIds.has(tx.id))
      .map((tx) => ({
        tx,
        left: getNetExpense(tx, refunded),
        person: tx.personId ? peopleById.get(tx.personId) : undefined,
      }))
      .filter(({ tx, left, person }) => {
        if (left <= 0) return false;
        if (!q) return true;
        return (
          tx.merchant.toLowerCase().includes(q) ||
          String(Math.abs(tx.amount)).startsWith(amountQuery) ||
          (person != null && personMatchesQuery(person, q))
        );
      });
  }, [open, transactions, refundId, drafts, people, query]);

  const setAmount = (transactionId: string, raw: string) => {
    const [intPart, ...rest] = raw.replace(/[^\d.]/g, '').split('.');
    const amount = rest.length === 0 ? intPart! : `${intPart}.${rest.join('').slice(0, 2)}`;
    onChange(drafts.map((d) => (d.transactionId === transactionId ? { ...d, amount } : d)));
  };

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <div>
      <p className="section-label mb-2">
        Pays back an expense <span className="font-normal normal-case">(optional)</span>
      </p>

      {drafts.length > 0 ? (
        <div
          role="group"
          aria-label="Kind of money back"
          className="flex p-1 mb-2 rounded-2xl bg-surface-2 border border-border"
        >
          {(
            [
              ['refund', 'Refund', 'Shop or service'],
              ['repayment', 'Repayment', 'Someone paid me back'],
            ] as const
          ).map(([value, label, hint]) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => onKindChange(value)}
              className={clsx(
                'flex-1 py-2 rounded-xl transition-all',
                kind === value ? 'bg-surface text-fg shadow-card' : 'text-muted',
              )}
            >
              <span className="block text-[14px] font-medium">{label}</span>
              <span className="block text-[13px] text-muted">{hint}</span>
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        {resolved.rows.map((row, index) => {
          const original = transactions.find((tx) => tx.id === row.transactionId);
          const draft = drafts[index];
          const name = original?.merchant ?? 'Deleted transaction';
          return (
            <div
              key={row.transactionId}
              className="rounded-2xl border border-border bg-surface-2 px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-fg text-[14px] font-medium truncate">{name}</p>
                  <p className="text-muted text-[13px]">
                    {original ? `${formatTransactionDate(original.createdAt)}, ` : ''}
                    up to {formatCurrency(row.available, currency)}
                  </p>
                </div>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`Amount paid back for ${name}`}
                  value={draft?.amount ?? String(row.amount)}
                  onChange={(event) => setAmount(row.transactionId, event.target.value)}
                  className="input-field !w-28 text-right tabular-nums"
                />
                <button
                  type="button"
                  onClick={() =>
                    onChange(drafts.filter((d) => d.transactionId !== row.transactionId))
                  }
                  aria-label={`Unlink ${name}`}
                  className="h-9 w-9 shrink-0 rounded-xl hover:bg-elevated flex items-center justify-center"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-muted">close</span>
                </button>
              </div>
              {row.error ? <p className="text-danger text-[13px] mt-2">{row.error}</p> : null}
            </div>
          );
        })}

        <Button variant="secondary" fullWidth onClick={() => setOpen(true)}>
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">link</span>
          {drafts.length > 0 ? 'Link another expense' : 'Link original expense'}
        </Button>
      </div>

      {resolved.overLinked ? (
        <p className="text-danger text-[13px] mt-2">
          Linked amounts add up to {formatCurrency(resolved.linked, currency)}, more than you
          received.
        </p>
      ) : drafts.length > 0 ? (
        <p className="text-muted text-[13px] mt-2">
          {formatCurrency(resolved.linked, currency)} {kind === 'repayment' ? 'repaid' : 'refunded'}
          {resolved.unlinked > 0
            ? `, ${formatCurrency(resolved.unlinked, currency)} not linked, counts as income`
            : ''}
        </p>
      ) : null}

      <BottomSheet open={open} title="Link original expense" onClose={close}>
        <div className="px-4 pb-4 flex flex-col gap-3">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, person or amount"
            aria-label="Search expenses"
            className="input-field"
          />
          {candidates.length === 0 ? (
            <p className="text-muted text-[14px] py-4 text-center">
              No expenses left to pay back{query.trim() ? ' match this search' : ''}.
            </p>
          ) : (
            <ul className="flex flex-col">
              {candidates.slice(0, MAX_RESULTS).map(({ tx, left, person }) => (
                <li key={tx.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange([...drafts, { transactionId: tx.id, amount: null }]);
                      close();
                    }}
                    className="w-full flex items-center justify-between gap-3 px-2 py-3 rounded-2xl text-left hover:bg-surface-2"
                  >
                    <span className="min-w-0">
                      <span className="block text-fg text-[14px] font-medium truncate">
                        {tx.merchant}
                      </span>
                      <span className="block text-muted text-[13px] truncate">
                        {formatTransactionDate(tx.createdAt)}
                        {person ? `, to ${person.name}` : ''}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-fg text-[14px] font-semibold tabular-nums">
                        {formatCurrency(Math.abs(tx.amount), currency)}
                      </span>
                      {left < Math.abs(tx.amount) ? (
                        <span className="block text-muted text-[13px] tabular-nums">
                          {formatCurrency(left, currency)} left
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {candidates.length > MAX_RESULTS ? (
            <p className="text-subtle text-[13px] text-center">
              Showing the latest {MAX_RESULTS} of {candidates.length}. Search to narrow down.
            </p>
          ) : null}
        </div>
      </BottomSheet>
    </div>
  );
}

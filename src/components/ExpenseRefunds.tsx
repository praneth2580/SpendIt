import { Link } from 'react-router-dom';
import { useAppSelector } from '../store/hooks';
import type { RefundKind, Transaction } from '../store/types';
import { formatCurrency, formatTransactionDate } from '../lib/format';
import { paymentMethodName, refundKindName } from '../lib/payment';
import { roundMoney } from '../lib/refunds';
import Button from './ui/Button';
import Card from './ui/Card';

/** Refunds and repayments received against one saved expense. */
export default function ExpenseRefunds({ expense }: { expense: Transaction }) {
  const { transactions, people, settings } = useAppSelector((state) => state.app);
  const currency = settings.currency;
  const refunds = transactions.flatMap((tx) => {
    const link = tx.refundLinks?.find((l) => l.transactionId === expense.id);
    return link ? [{ tx, amount: link.amount }] : [];
  });
  const refunded = roundMoney(refunds.reduce((sum, r) => sum + r.amount, 0));
  const left = roundMoney(Math.abs(expense.amount) - refunded);

  const addLink = (kind: RefundKind) => {
    const params = new URLSearchParams({
      type: 'income',
      amount: String(left),
      refundOf: expense.id,
      refundKind: kind,
    });
    if (expense.accountId) params.set('accountId', expense.accountId);
    // A refund comes from whoever was paid; a repayment usually comes from someone else.
    if (kind === 'refund' && expense.personId) params.set('personId', expense.personId);
    return `/add?${params.toString()}`;
  };

  return (
    <Card padding="md">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-fg font-semibold">Money back</h2>
        {left <= 0 ? (
          <span className="text-success text-[13px] font-medium">Fully paid back</span>
        ) : null}
      </div>
      {refunds.length === 0 ? (
        <p className="text-muted text-[13px] mt-2">No refunds or repayments yet.</p>
      ) : (
        <>
          <ul className="mt-2">
            {refunds.map(({ tx, amount }) => {
              const person = people.find((p) => p.id === tx.personId);
              return (
                <li key={tx.id}>
                  <Link
                    to={`/transactions/${tx.id}`}
                    className="flex items-center justify-between gap-3 py-2 rounded-xl hover:bg-surface-2"
                  >
                    <span className="min-w-0">
                      <span className="block text-fg text-[14px] truncate">{tx.merchant}</span>
                      <span className="block text-muted text-[12px]">
                        {formatTransactionDate(tx.createdAt)}
                        {` · ${refundKindName(tx.refundKind)}`}
                        {person ? ` from ${person.name}` : ''}
                        {tx.paymentMethod ? ` · ${paymentMethodName(tx.paymentMethod)}` : ''}
                        {amount < tx.amount
                          ? ` · part of ${formatCurrency(tx.amount, currency)}`
                          : ''}
                      </span>
                    </span>
                    <span className="text-success font-semibold tabular-nums shrink-0">
                      {formatCurrency(amount, currency, { showSign: true })}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="text-muted text-[13px] mt-2 pt-2 border-t border-border tabular-nums">
            Final cost to you:{' '}
            <span className="text-fg font-semibold">{formatCurrency(left, currency)}</span>
          </p>
        </>
      )}
      {left > 0 ? (
        <div className="flex gap-2 mt-3">
          <Button size="sm" variant="secondary" fullWidth to={addLink('refund')}>
            Add refund
          </Button>
          <Button size="sm" variant="secondary" fullWidth to={addLink('repayment')}>
            Add repayment
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

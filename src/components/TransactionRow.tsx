import { Link } from 'react-router-dom';
import clsx from 'clsx';
import type { Account, Category, Person, Transaction } from '../store/types';
import { isSalary, SALARY_ICON } from '../lib/salary';
import { formatCurrency, formatTransactionDate } from '../lib/format';
import { paymentMethodName, refundKindName } from '../lib/payment';
import { getLinkedRefundTotal } from '../lib/refunds';

type TransactionRowProps = {
  transaction: Transaction;
  currency: string;
  category?: Category;
  account?: Account;
  fromAccount?: Account;
  toAccount?: Account;
  person?: Person;
  /** Someone else who paid this expense */
  payer?: Person;
  /** Expenses only: total refunded so far */
  refundedAmount?: number;
  /** Off where the list already groups by day */
  showDate?: boolean;
  to: string;
};

export default function TransactionRow({
  transaction,
  currency,
  category,
  account,
  fromAccount,
  toAccount,
  person,
  payer,
  refundedAmount = 0,
  showDate = true,
  to,
}: TransactionRowProps) {
  const isTransfer = transaction.type === 'transfer';
  const isIncome = transaction.type === 'income';
  const salary = isSalary(transaction);
  const refundAmount = isIncome ? getLinkedRefundTotal(transaction) : refundedAmount;
  const isWhole = refundAmount >= Math.abs(transaction.amount);
  const kind = refundKindName(transaction.refundKind);
  const refundLabel =
    refundAmount <= 0
      ? null
      : isIncome
        ? isWhole
          ? kind
          : `${formatCurrency(refundAmount, currency)} ${kind.toLowerCase()}`
        : isWhole
          ? 'Fully paid back'
          : `${formatCurrency(refundAmount, currency)} back`;

  const categoryName =
    category && transaction.splits?.length
      ? `${category.name} + ${transaction.splits.length} more`
      : category?.name;
  const details = [
    showDate ? formatTransactionDate(transaction.createdAt) : null,
    person ? `${isIncome ? 'from' : 'to'} ${person.name}` : categoryName,
    payer ? `paid by ${payer.name}` : null,
    transaction.shares?.length ? `shared with ${transaction.shares.length}` : null,
    transaction.offsetId ? 'no money moved' : null,
    isTransfer
      ? fromAccount && toAccount
        ? `${fromAccount.name} to ${toAccount.name}`
        : fromAccount
          ? `from ${fromAccount.name}`
          : toAccount
            ? `to ${toAccount.name}`
            : null
      : account?.name,
    paymentMethodName(transaction.paymentMethod),
  ].filter((part, index, all) => part && all.indexOf(part) === index);

  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2 transition-colors"
    >
      <span
        aria-hidden="true"
        className={clsx(
          'h-10 w-10 shrink-0 rounded-full flex items-center justify-center',
          isIncome ? 'bg-success-muted text-success' : 'bg-[var(--input-bg)] text-fg',
        )}
      >
        <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
          {salary ? SALARY_ICON : transaction.icon}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-fg text-[16px] font-medium leading-snug">
          <span className="min-w-0 truncate">{transaction.merchant}</span>
          {/* The icon already marks it; the tag helps when the name doesn't say salary. */}
          {salary && !/salary/i.test(transaction.merchant) ? (
            <span className="shrink-0 rounded-md bg-success-muted px-1.5 py-0.5 text-[12px] font-semibold leading-none text-success">
              Salary
            </span>
          ) : null}
        </span>
        <span className="block text-muted text-[14px] leading-snug truncate">
          {details.join(', ')}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span
          className={clsx(
            'block text-[16px] font-semibold tabular-nums leading-snug',
            isTransfer ? 'text-muted' : isIncome ? 'text-success' : 'text-fg',
          )}
        >
          {isIncome ? '+' : ''}
          {formatCurrency(Math.abs(transaction.amount), currency)}
        </span>
        {refundLabel ? (
          <span className="block text-muted text-[14px] leading-snug tabular-nums">
            {refundLabel}
          </span>
        ) : null}
      </span>
    </Link>
  );
}

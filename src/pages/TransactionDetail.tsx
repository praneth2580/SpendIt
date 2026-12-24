import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ConfirmDialog from '../components/ConfirmDialog';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { deleteTransaction, updateTransaction } from '../store/appSlice';
import { formatCurrency, formatTransactionDate, getCurrencySymbol } from '../lib/format';
import { evaluateExpression } from '../lib/calc';
import {
  getLinkedRefundTotal,
  getRefundedByExpense,
  resolveRefundDrafts,
  toRefundDrafts,
  type RefundLinkDraft,
} from '../lib/refunds';
import PaymentMethodPicker from '../components/PaymentMethodPicker';
import { paymentRoleLabel } from '../lib/payment';
import PersonPicker from '../components/PersonPicker';
import RefundLinksEditor from '../components/RefundLinksEditor';
import { personRoleLabel } from '../lib/people';
import ExpenseRefunds from '../components/ExpenseRefunds';
import type { PaymentMethod, RefundKind } from '../store/types';
import PickerTile, { PickerRail } from '../components/PickerTile';
import { categoryStyles, iconColorStyles } from '../lib/styles';

function toDatetimeLocalValue(isoDate: string): string {
  const date = new Date(isoDate);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDatetimeLocalValue(value: string): string {
  return new Date(value).toISOString();
}

export default function TransactionDetail() {
  const { id } = useParams<{ id: string }>();
  // Linked refunds open on this same route, so reset unsaved edits per transaction.
  return <TransactionEditor key={id} id={id} />;
}

function TransactionEditor({ id }: { id: string | undefined }) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { transactions, categories, accounts, settings } = useAppSelector(
    (state) => state.app,
  );

  const transaction = useMemo(
    () => transactions.find((item) => item.id === id),
    [id, transactions],
  );

  const [type, setType] = useState<'expense' | 'income' | 'transfer' | null>(null);
  const [amount, setAmount] = useState<string | null>(null);
  const [merchant, setMerchant] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [fromAccountId, setFromAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  const [createdAtLocal, setCreatedAtLocal] = useState<string | null>(null);
  // null = unchanged
  const [person, setPerson] = useState<{ id: string | undefined } | null>(null);
  const [payment, setPayment] = useState<{ method: PaymentMethod | undefined } | null>(null);
  const [refundKind, setRefundKind] = useState<RefundKind | null>(null);
  const [refundDrafts, setRefundDrafts] = useState<RefundLinkDraft[] | null>(null);
  const [calculatorMode, setCalculatorMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const resolvedType = type ?? transaction?.type ?? 'expense';
  const resolvedAmount =
    amount ??
    (transaction ? String(Math.abs(transaction.amount)) : '');
  const resolvedMerchant = merchant ?? transaction?.merchant ?? '';
  const resolvedCategoryId =
    categoryId ?? transaction?.categoryId ?? categories[0]?.id ?? '';
  const resolvedAccountId =
    accountId ?? transaction?.accountId ?? accounts[0]?.id ?? '';
  const resolvedFromAccountId =
    fromAccountId ?? transaction?.fromAccountId ?? accounts[0]?.id ?? '';
  const resolvedToAccountId =
    toAccountId ??
    transaction?.toAccountId ??
    (accounts.length > 1 ? accounts[1]!.id : accounts[0]?.id ?? '');
  const resolvedCreatedAt =
    createdAtLocal ??
    (transaction ? toDatetimeLocalValue(transaction.createdAt) : '');

  const currency = settings.currency;
  const currencySymbol = getCurrencySymbol(currency);
  const selectedCategory = categories.find((c) => c.id === resolvedCategoryId);
  const selectedAccount = accounts.find((a) => a.id === resolvedAccountId);
  const selectedFromAccount = accounts.find((a) => a.id === resolvedFromAccountId);
  const selectedToAccount = accounts.find((a) => a.id === resolvedToAccountId);
  const calc = calculatorMode ? evaluateExpression(resolvedAmount) : null;
  const resolvedNumericAmount = calculatorMode
    ? calc && calc.ok
      ? calc.value
      : Number.NaN
    : Number.parseFloat(resolvedAmount);
  const amountIsValid = Number.isFinite(resolvedNumericAmount) && resolvedNumericAmount > 0;

  const resolvedPersonId = person ? person.id : transaction?.personId;
  const resolvedPaymentMethod = payment ? payment.method : transaction?.paymentMethod;
  const resolvedRefundKind = refundKind ?? transaction?.refundKind ?? 'refund';
  const resolvedRefundDrafts = refundDrafts ?? toRefundDrafts(transaction?.refundLinks);
  const refund = resolveRefundDrafts({
    drafts: resolvedRefundDrafts,
    refundAmount: resolvedNumericAmount,
    transactions,
    refundId: transaction?.id,
  });
  const refundedOnThis = transaction
    ? (getRefundedByExpense(transactions).get(transaction.id) ?? 0)
    : 0;
  const refundConflict =
    refundedOnThis > 0 && (resolvedType !== 'expense' || resolvedNumericAmount < refundedOnThis);
  const refundIsValid = !refundConflict && (resolvedType !== 'income' || refund.valid);

  if (!transaction) {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/transactions"
          className="inline-flex items-center gap-1 text-brand text-[14px] font-medium w-fit"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
          Back
        </Link>
        <Card padding="lg" className="text-center">
          <p className="text-fg font-semibold">Transaction not found</p>
          <p className="text-muted text-[14px] mt-2">
            It may have been deleted or the link is invalid.
          </p>
          <Button to="/transactions" className="mt-4">
            View all transactions
          </Button>
        </Card>
      </div>
    );
  }

  const iconStyle = iconColorStyles[transaction.iconColor];

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!amountIsValid || !refundIsValid) return;
    if (resolvedType === 'transfer') {
      if (!selectedFromAccount || !selectedToAccount) return;
      if (selectedFromAccount.id === selectedToAccount.id) return;
    } else {
      if (!selectedAccount || (resolvedType === 'expense' && !selectedCategory)) return;
    }

    setSaving(true);
    try {
      await dispatch(
        updateTransaction({
          id: transaction.id,
          merchant:
            resolvedMerchant.trim() ||
            (resolvedType === 'transfer'
              ? 'Transfer'
              : resolvedType === 'income'
                ? 'Income'
                : (selectedCategory?.name ?? 'Expense')),
          amount:
            resolvedType === 'expense'
              ? -Math.abs(resolvedNumericAmount)
              : Math.abs(resolvedNumericAmount),
          icon:
            resolvedType === 'transfer'
              ? 'swap_horiz'
              : resolvedType === 'income'
                ? 'arrow_downward'
                : (selectedCategory?.icon ?? transaction.icon),
          iconColor:
            resolvedType === 'transfer'
              ? 'primary'
              : resolvedType === 'income'
                ? 'secondary'
                : 'white',
          categoryId: resolvedType === 'expense' ? selectedCategory?.id : undefined,
          accountId: resolvedType === 'transfer' ? undefined : selectedAccount?.id,
          fromAccountId: resolvedType === 'transfer' ? selectedFromAccount?.id : undefined,
          toAccountId: resolvedType === 'transfer' ? selectedToAccount?.id : undefined,
          type: resolvedType,
          personId: resolvedType === 'transfer' ? undefined : resolvedPersonId,
          paymentMethod: resolvedType === 'transfer' ? undefined : resolvedPaymentMethod,
          refundKind:
            resolvedType === 'income' && refund.rows.length > 0 ? resolvedRefundKind : undefined,
          refundLinks:
            resolvedType === 'income' && refund.rows.length > 0
              ? refund.rows.map((row) => ({
                  transactionId: row.transactionId,
                  amount: row.amount,
                }))
              : undefined,
          createdAt: fromDatetimeLocalValue(resolvedCreatedAt),
        }),
      ).unwrap();
      navigate('/transactions');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await dispatch(deleteTransaction(transaction.id)).unwrap();
      navigate('/transactions');
    } finally {
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  return (
    <>
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <Link
            to="/transactions"
            className="h-10 w-10 rounded-2xl border border-border bg-surface-2 hover:bg-elevated transition-colors flex items-center justify-center shrink-0"
            aria-label="Back to transactions"
          >
            <span className="material-symbols-outlined text-muted">arrow_back</span>
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="page-title truncate">Edit transaction</h1>
            <p className="text-muted text-[13px] mt-0.5">
              {formatTransactionDate(transaction.createdAt)}
            </p>
          </div>
        </div>

        <Card padding="md" className="flex items-center gap-4">
          <div
            className={clsx(
              'w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border',
              iconStyle.bg,
              iconStyle.border,
            )}
          >
            <span className={clsx('material-symbols-outlined', iconStyle.text)}>
              {transaction.icon}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-fg font-semibold truncate">{transaction.merchant}</p>
            <p
              className={clsx(
                'text-h2 font-bold tabular-nums mt-0.5',
                transaction.amount > 0 ? 'text-success' : 'text-fg',
              )}
            >
              {formatCurrency(transaction.amount, currency, { showSign: true })}
            </p>
          </div>
        </Card>

        {transaction.type === 'expense' ? <ExpenseRefunds expense={transaction} /> : null}

        <form onSubmit={handleSave} className="flex flex-col gap-5">
          <div className="flex p-1 rounded-2xl bg-surface-2 border border-border">
            {(['expense', 'income', 'transfer'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setType(value)}
                className={clsx(
                  'flex-1 py-2.5 rounded-xl text-[14px] font-medium capitalize transition-all',
                  resolvedType === value
                    ? 'bg-surface text-fg shadow-card'
                    : 'text-muted',
                )}
              >
                {value}
              </button>
            ))}
          </div>

          <div>
            <label className="section-label mb-2 block" htmlFor="tx-amount">
              Amount
            </label>
            <div className="flex items-center gap-2 rounded-2xl border border-border bg-surface-2 px-4 py-3">
              <span className="text-muted text-[15px]">{currencySymbol}</span>
              <input
                id="tx-amount"
                type="text"
                inputMode="decimal"
                value={resolvedAmount}
                onChange={(event) => {
                  if (calculatorMode) {
                    setAmount(event.target.value.replace(/[^\d.+\-*/() ]/g, '').slice(0, 200));
                    return;
                  }

                  const cleaned = event.target.value.replace(/[^\d.]/g, '');
                  const [intPart, ...rest] = cleaned.split('.');
                  const dec = rest.join('');
                  setAmount(rest.length === 0 ? intPart : `${intPart}.${dec.slice(0, 2)}`);
                }}
                className="flex-1 bg-transparent text-fg text-h2 font-semibold tabular-nums outline-none"
              />
              <button
                type="button"
                onClick={() => setCalculatorMode((p) => !p)}
                className={clsx(
                  'shrink-0 px-2.5 py-1.5 rounded-xl text-[12px] font-semibold border transition-colors',
                  calculatorMode
                    ? 'bg-brand-muted border-brand/30 text-brand'
                    : 'bg-surface-2 border-border text-muted hover:bg-elevated',
                )}
              >
                Calc
              </button>
            </div>
            {calculatorMode ? (
              <p className="text-[12px] mt-2">
                {calc && calc.ok ? (
                  <span className="text-success tabular-nums">= {calc.value.toFixed(2)}</span>
                ) : (
                  <span className="text-amber-400">Enter a valid expression</span>
                )}
              </p>
            ) : null}
          </div>

          <div>
            <label className="section-label mb-2 block" htmlFor="tx-merchant">
              Description
            </label>
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface-2 px-4 py-3">
              <span className="material-symbols-outlined text-muted">edit_note</span>
              <input
                id="tx-merchant"
                type="text"
                value={resolvedMerchant}
                onChange={(event) => setMerchant(event.target.value)}
                className="flex-1 bg-transparent text-fg outline-none placeholder:text-subtle"
                placeholder="Merchant or note"
              />
            </div>
          </div>

          <div>
            <label className="section-label mb-2 block" htmlFor="tx-date">
              Date & time
            </label>
            <input
              id="tx-date"
              type="datetime-local"
              value={resolvedCreatedAt}
              onChange={(event) => setCreatedAtLocal(event.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <p className="section-label mb-2">Account</p>
            {resolvedType === 'transfer' ? (
              <div className="flex flex-col gap-4">
                <div>
                  <p className="section-label mb-2">From account</p>
                  {accounts.length === 0 ? (
                    <p className="text-muted text-[13px]">
                      Add an account in{' '}
                      <Link to="/settings" className="text-brand">
                        Settings
                      </Link>
                      .
                    </p>
                  ) : (
                    <PickerRail>
                      {accounts.map((account) => (
                        <PickerTile
                          key={account.id}
                          active={account.id === resolvedFromAccountId}
                          onClick={() => setFromAccountId(account.id)}
                          icon={account.icon}
                          label={account.name}
                        />
                      ))}
                    </PickerRail>
                  )}
                </div>

                <div>
                  <p className="section-label mb-2">To account</p>
                  {accounts.length === 0 ? (
                    <p className="text-muted text-[13px]">
                      Add an account in{' '}
                      <Link to="/settings" className="text-brand">
                        Settings
                      </Link>
                      .
                    </p>
                  ) : (
                    <PickerRail>
                      {accounts.map((account) => (
                        <PickerTile
                          key={account.id}
                          active={account.id === resolvedToAccountId}
                          onClick={() => setToAccountId(account.id)}
                          icon={account.icon}
                          label={account.name}
                        />
                      ))}
                    </PickerRail>
                  )}
                  {selectedFromAccount && selectedToAccount && selectedFromAccount.id === selectedToAccount.id ? (
                    <p className="text-danger text-[12px] mt-2">
                      From and To accounts must be different.
                    </p>
                  ) : null}
                </div>
              </div>
            ) : accounts.length === 0 ? (
              <p className="text-muted text-[13px]">
                Add an account in{' '}
                <Link to="/settings" className="text-brand">
                  Settings
                </Link>
                .
              </p>
            ) : (
              <PickerRail>
                {accounts.map((account) => (
                  <PickerTile
                    key={account.id}
                    active={account.id === resolvedAccountId}
                    onClick={() => setAccountId(account.id)}
                    icon={account.icon}
                    label={account.name}
                  />
                ))}
              </PickerRail>
            )}
          </div>

          {resolvedType === 'expense' ? (
            <div>
              <p className="section-label mb-2">Category</p>
              {categories.length === 0 ? (
                <p className="text-muted text-[13px]">
                  Create a category when adding expenses from the home screen.
                </p>
              ) : (
                <PickerRail>
                  {categories.map((category) => {
                    const styles = categoryStyles[category.color];
                    const active = category.id === resolvedCategoryId;
                    return (
                      <PickerTile
                        key={category.id}
                        active={active}
                        onClick={() => setCategoryId(category.id)}
                        icon={category.icon}
                        label={category.name}
                        iconClassName={active ? styles.text : 'text-muted'}
                      />
                    );
                  })}
                </PickerRail>
              )}
            </div>
          ) : resolvedType === 'income' ? (
            <div className="rounded-2xl bg-success-muted border border-success/20 px-4 py-3 text-success text-[13px]">
              Income is not tied to a spending category.
            </div>
          ) : (
            <div className="rounded-2xl bg-brand-muted border border-brand/25 px-4 py-3 text-brand text-[13px]">
              Transfers move money between accounts and don’t affect spending totals.
            </div>
          )}

          {resolvedType !== 'transfer' ? (
            <>
              <PersonPicker
                label={personRoleLabel(resolvedType)}
                value={resolvedPersonId}
                onChange={(personId) => setPerson({ id: personId })}
              />
              <PaymentMethodPicker
                label={paymentRoleLabel(resolvedType)}
                value={resolvedPaymentMethod}
                onChange={(method) => setPayment({ method })}
              />
            </>
          ) : null}

          {resolvedType === 'income' ? (
            <RefundLinksEditor
              drafts={resolvedRefundDrafts}
              resolved={refund}
              onChange={setRefundDrafts}
              kind={resolvedRefundKind}
              onKindChange={setRefundKind}
              refundId={transaction.id}
            />
          ) : null}

          <div className="flex flex-col gap-2 pt-1">
            {refundConflict ? (
              <p className="text-danger text-[13px]">
                {formatCurrency(refundedOnThis, currency)} is already paid back on this expense.
                Keep it an expense of at least that amount, or unlink the money back first.
              </p>
            ) : null}
            <Button
              type="submit"
              fullWidth
              disabled={
                saving ||
                deleting ||
                !amountIsValid ||
                !refundIsValid ||
                (resolvedType === 'transfer'
                  ? !selectedFromAccount ||
                    !selectedToAccount ||
                    selectedFromAccount.id === selectedToAccount.id
                  : !selectedAccount || (resolvedType === 'expense' && !selectedCategory))
              }
            >
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
            <Button
              type="button"
              variant="danger"
              fullWidth
              disabled={saving || deleting}
              onClick={() => setShowDeleteConfirm(true)}
            >
              Delete transaction
            </Button>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={showDeleteConfirm}
        title="Delete transaction?"
        description={`"${transaction.merchant}" will be removed permanently. Account balances and category totals will update.${
          refundedOnThis > 0
            ? ` ${formatCurrency(refundedOnThis, currency)} already paid back will count as income instead.`
            : getLinkedRefundTotal(transaction) > 0
              ? ' The original expense will count in full again.'
              : ''
        }`}
        confirmLabel="Delete"
        cancelLabel="Keep"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => {
          if (!deleting) setShowDeleteConfirm(false);
        }}
      />
    </>
  );
}

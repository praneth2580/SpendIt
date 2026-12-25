import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ConfirmDialog from '../components/ConfirmDialog';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { deleteTransaction, updateTransaction } from '../store/appSlice';
import { formatCurrency, fromDatetimeLocalValue, getCurrencySymbol, toDatetimeLocalValue } from '../lib/format';
import { evaluateAmount, formatAmountValue, formatExpression, isCalculation } from '../lib/calc';
import AmountCalculator from '../components/AmountCalculator';
import BottomSheet from '../components/BottomSheet';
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
import PageHeader from '../components/PageHeader';
import ExpenseRefunds from '../components/ExpenseRefunds';
import ShareEditor from '../components/ShareEditor';
import SplitEditor from '../components/SplitEditor';
import { resolveShares, toShareDraft, type ShareDraft } from '../lib/debts';
import { resolveSplits, toSplitDrafts, type SplitDraft } from '../lib/splits';
import type { PaymentMethod, RefundKind } from '../store/types';
import PickerTile, { PickerRail } from '../components/PickerTile';
import ReceiptPhotos from '../components/ReceiptPhotos';
import TagInput from '../components/TagInput';
import { isSalary, SALARY_ICON } from '../lib/salary';

export default function TransactionDetail() {
  const { id } = useParams<{ id: string }>();
  // Linked refunds open on this same route, so reset unsaved edits per transaction.
  return <TransactionEditor key={id} id={id} />;
}

function TransactionEditor({ id }: { id: string | undefined }) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { transactions, categories, accounts, people, settings } = useAppSelector(
    (state) => state.app,
  );

  const transaction = useMemo(
    () => transactions.find((item) => item.id === id),
    [id, transactions],
  );

  const [type, setType] = useState<'expense' | 'income' | 'transfer' | null>(null);
  const [amount, setAmount] = useState<string | null>(null);
  const [merchant, setMerchant] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [tags, setTags] = useState<string[] | null>(null);
  const [salary, setSalary] = useState<boolean | null>(null);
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
  const [splitDrafts, setSplitDrafts] = useState<SplitDraft[] | null>(null);
  const [shareDraft, setShareDraft] = useState<ShareDraft | null>(null);
  const [paidItMyself, setPaidItMyself] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const resolvedType = type ?? transaction?.type ?? 'expense';
  const resolvedAmount =
    amount ??
    (transaction ? String(Math.abs(transaction.amount)) : '');
  const resolvedMerchant = merchant ?? transaction?.merchant ?? '';
  const resolvedNote = note ?? transaction?.note ?? '';
  const resolvedTags = tags ?? transaction?.tags ?? [];
  const resolvedSalary = salary ?? (transaction ? isSalary(transaction) : false);
  const resolvedCategoryId =
    categoryId ?? transaction?.categoryId ?? '';
  const resolvedAccountId =
    accountId ?? transaction?.accountId ?? accounts[0]?.id ?? '';
  const resolvedFromAccountId =
    fromAccountId ??
    transaction?.fromAccountId ??
    // A saved transfer without this account keeps it that way.
    (transaction?.type === 'transfer' ? '' : (transaction?.accountId ?? accounts[0]?.id ?? ''));
  const resolvedToAccountId =
    toAccountId ??
    transaction?.toAccountId ??
    (transaction?.type === 'transfer'
      ? ''
      : (accounts.find((a) => a.id !== resolvedFromAccountId)?.id ?? ''));
  const resolvedCreatedAt =
    createdAtLocal ??
    (transaction ? toDatetimeLocalValue(transaction.createdAt) : '');

  const currency = settings.currency;
  const currencySymbol = getCurrencySymbol(currency);
  const selectedCategory = categories.find((c) => c.id === resolvedCategoryId);
  const selectedAccount = accounts.find((a) => a.id === resolvedAccountId);
  const selectedFromAccount = accounts.find((a) => a.id === resolvedFromAccountId);
  const selectedToAccount = accounts.find((a) => a.id === resolvedToAccountId);
  const amountResult = evaluateAmount(resolvedAmount);
  const resolvedNumericAmount = amountResult.ok ? amountResult.value : Number.NaN;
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
  const payer =
    resolvedType === 'expense' && !paidItMyself
      ? people.find((p) => p.id === transaction?.paidById)
      : undefined;
  const settledWith = transaction?.settlesDebt
    ? people.find((p) => p.id === transaction.personId)
    : undefined;
  const resolvedShareDraft = shareDraft ?? toShareDraft(transaction?.shares);
  const share = resolveShares(resolvedShareDraft, resolvedNumericAmount);
  const resolvedSplitDrafts = splitDrafts ?? toSplitDrafts(transaction?.splits);
  const split = resolveSplits(resolvedSplitDrafts, resolvedNumericAmount, resolvedCategoryId);
  const partsAreValid =
    resolvedType !== 'expense' || (!split.error && (Boolean(payer) || !share.error));
  const accountsAreValid =
    resolvedType === 'transfer'
      ? !resolvedFromAccountId || resolvedFromAccountId !== resolvedToAccountId
      : Boolean(selectedAccount || payer) &&
        (resolvedType !== 'expense' || Boolean(selectedCategory));
  const refundIsValid = !refundConflict && (resolvedType !== 'income' || refund.valid);

  if (!transaction) {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/transactions"
          className="inline-flex items-center gap-1 text-brand text-[14px] font-medium w-fit"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[20px]">arrow_back</span>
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


  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!amountIsValid || !refundIsValid || !partsAreValid || !accountsAreValid) return;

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
              ? transaction.settlesDebt
                ? transaction.icon
                : 'swap_horiz'
              : resolvedType === 'income'
                ? resolvedSalary
                  ? SALARY_ICON
                  : 'arrow_downward'
                : (selectedCategory?.icon ?? transaction.icon),
          iconColor:
            resolvedType === 'transfer'
              ? 'primary'
              : resolvedType === 'income'
                ? 'secondary'
                : 'white',
          categoryId: resolvedType === 'expense' ? selectedCategory?.id : undefined,
          accountId: resolvedType === 'transfer' || payer ? undefined : selectedAccount?.id,
          fromAccountId: resolvedType === 'transfer' ? selectedFromAccount?.id : undefined,
          toAccountId: resolvedType === 'transfer' ? selectedToAccount?.id : undefined,
          type: resolvedType,
          personId:
            resolvedType === 'transfer' && !transaction.settlesDebt ? undefined : resolvedPersonId,
          settlesDebt: resolvedType === 'transfer' ? transaction.settlesDebt : undefined,
          paidById: payer?.id,
          splits:
            resolvedType === 'expense' && split.splits.length > 0 ? split.splits : undefined,
          shares:
            resolvedType === 'expense' && !payer && share.shares.length > 0
              ? share.shares
              : undefined,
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
          note: resolvedNote.trim() || undefined,
          tags: resolvedTags.length > 0 ? resolvedTags : undefined,
          salary: resolvedType === 'income' && resolvedSalary ? true : undefined,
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
        <PageHeader
          title={transaction.merchant}
          back={{ to: '/transactions', label: 'Back to activity' }}
          actions={
            <button
              type="button"
              aria-label="Delete transaction"
              disabled={saving || deleting}
              onClick={() => setShowDeleteConfirm(true)}
              className="-mr-2.5 h-11 w-11 shrink-0 rounded-full flex items-center justify-center text-danger hover:bg-danger-muted"
            >
              <span aria-hidden="true" className="material-symbols-outlined">delete</span>
            </button>
          }
        />

        {transaction.type === 'expense' ? <ExpenseRefunds expense={transaction} /> : null}

        {transaction.offsetId ? (
          <Card>
            <p className="text-fg text-[16px]">
              {formatCurrency(Math.abs(transaction.amount), currency)} that you owed each other was
              set off. No money moved, so there is nothing to edit.
            </p>
            <p className="text-muted text-[14px] mt-2">
              Delete it to bring both amounts back.
            </p>
          </Card>
        ) : (
          <form onSubmit={handleSave} className="flex flex-col gap-5">
            <div className="flex p-1 rounded-xl bg-surface">
              {(['expense', 'income', 'transfer'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setType(value)}
                  className={clsx(
                    'flex-1 h-10 rounded-lg text-[15px] font-semibold capitalize transition-colors',
                    resolvedType === value
                      ? 'bg-brand-muted text-brand'
                      : 'text-muted',
                  )}
                >
                  {value}
                </button>
              ))}
            </div>

            <div>
              <p id="tx-amount-label" className="section-label mb-2">
                {payer ? 'Your part' : 'Amount'}
              </p>
              <button
                type="button"
                id="tx-amount"
                aria-labelledby="tx-amount-label tx-amount"
                onClick={() => setShowCalculator(true)}
                className="w-full flex items-center gap-2 rounded-xl bg-surface px-4 py-3 text-left"
              >
                <span className="text-muted text-[15px]">{currencySymbol}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-fg text-[1.75rem] leading-tight font-semibold tabular-nums">
                    {amountResult.ok ? formatAmountValue(amountResult.value) : '—'}
                  </span>
                  {isCalculation(resolvedAmount) ? (
                    <span className="block text-muted text-[14px] tabular-nums truncate">
                      {formatExpression(resolvedAmount)}
                    </span>
                  ) : null}
                </span>
                <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-muted">calculate</span>
              </button>
            </div>

            <div>
              <label className="section-label mb-2 block" htmlFor="tx-merchant">
                Description
              </label>
              <input
                id="tx-merchant"
                type="text"
                value={resolvedMerchant}
                onChange={(event) => setMerchant(event.target.value)}
                className="input-field !bg-surface"
                placeholder="Where or what?"
              />
            </div>

            <div>
              <label className="section-label mb-2 block" htmlFor="tx-note">
                Note
              </label>
              <textarea
                id="tx-note"
                value={resolvedNote}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                className="input-field !h-auto !bg-surface py-3"
                placeholder="Anything to remember about it"
              />
            </div>

            <TagInput value={resolvedTags} onChange={setTags} fieldClassName="bg-surface" />

            <div>
              <label className="section-label mb-2 block" htmlFor="tx-date">
                When
              </label>
              <input
                id="tx-date"
                type="datetime-local"
                value={resolvedCreatedAt}
                onChange={(event) => setCreatedAtLocal(event.target.value)}
                className="input-field !bg-surface"
              />
            </div>

            {payer ? (
              <Card>
                <p className="text-fg text-[16px]">
                  {payer.name} paid this, so it didn’t come out of your accounts.
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  className="mt-3"
                  onClick={() => setPaidItMyself(true)}
                >
                  I paid it myself
                </Button>
              </Card>
            ) : null}
            {settledWith && resolvedType === 'transfer' ? (
              <p className="text-muted text-[15px]">
                You paid {settledWith.name} back. This isn’t counted as spending again.
              </p>
            ) : null}

            <div hidden={Boolean(payer)}>
              <p className="section-label mb-2">Account</p>
              {resolvedType === 'transfer' ? (
                <div className="flex flex-col gap-4">
                  <div>
                    <p className="section-label mb-2">From account</p>
                    {accounts.length === 0 ? (
                      <p className="text-muted text-[14px]">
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
                        <PickerTile
                          active={!resolvedFromAccountId}
                          onClick={() => setFromAccountId('')}
                          icon="block"
                          label="Not in SpendIt"
                          aria-label="From an account that isn’t in SpendIt"
                        />
                      </PickerRail>
                    )}
                  </div>

                  <div>
                    <p className="section-label mb-2">To account</p>
                    {accounts.length === 0 ? (
                      <p className="text-muted text-[14px]">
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
                        <PickerTile
                          active={!resolvedToAccountId}
                          onClick={() => setToAccountId('')}
                          icon="block"
                          label="Not in SpendIt"
                          aria-label="To an account that isn’t in SpendIt"
                        />
                      </PickerRail>
                    )}
                    {selectedFromAccount && selectedToAccount && selectedFromAccount.id === selectedToAccount.id ? (
                      <p className="text-danger text-[13px] mt-2">
                        From and To accounts must be different.
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : accounts.length === 0 ? (
                <p className="text-muted text-[14px]">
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
                  <p className="text-muted text-[14px]">
                    Create a category when adding expenses from the home screen.
                  </p>
                ) : (
                  <PickerRail>
                    {categories.map((category) => {
                      const active = category.id === resolvedCategoryId;
                      return (
                        <PickerTile
                          key={category.id}
                          active={active}
                          onClick={() => setCategoryId(category.id)}
                          icon={category.icon}
                          label={category.name}
                        />
                      );
                    })}
                  </PickerRail>
                )}
              </div>
            ) : null}

            {resolvedType === 'expense' && categories.length > 1 ? (
              <SplitEditor
                drafts={resolvedSplitDrafts}
                onChange={setSplitDrafts}
                mainCategoryId={resolvedCategoryId}
                rest={split.rest}
                error={split.error}
              />
            ) : null}
            {resolvedType === 'expense' && !payer ? (
              <ShareEditor
                draft={resolvedShareDraft}
                onChange={setShareDraft}
                resolved={share}
                canChangePayer={false}
              />
            ) : null}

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
              <label className="flex items-center gap-3 rounded-xl bg-surface px-4 py-3">
                <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-success">{SALARY_ICON}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-fg text-[16px] font-medium">This is my salary</span>
                  <span className="block text-muted text-[14px]">Marked in lists, and shown on Home and in Insights</span>
                </span>
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0 accent-brand"
                  checked={resolvedSalary}
                  onChange={(event) => setSalary(event.target.checked)}
                />
              </label>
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

            <ReceiptPhotos transactionId={transaction.id} />

            <div className="sticky bottom-0 -mx-4 bg-app px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col gap-2 md:static md:mx-0 md:px-0">
              {refundConflict ? (
                <p className="text-danger text-[14px]">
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
                  !partsAreValid ||
                  !accountsAreValid
                }
              >
                {saving ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </form>
        )}
      </div>

      <BottomSheet
        open={showCalculator}
        title="Amount"
        onClose={() => setShowCalculator(false)}
      >
        <div className="px-4 pb-4">
          <AmountCalculator
            value={resolvedAmount}
            onChange={setAmount}
            onDone={() => setShowCalculator(false)}
            doneLabel="Done"
            currencySymbol={currencySymbol}
          />
        </div>
      </BottomSheet>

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

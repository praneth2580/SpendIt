import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { addTransaction } from '../store/appSlice';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { fromDatetimeLocalValue, getCurrencySymbol, toDatetimeLocalValue } from '../lib/format';
import { findCategoryForNote, sortByUse } from '../lib/usage';
import {
  evaluateAmount,
  formatAmountValue,
  formatExpression,
  isCalculation,
} from '../lib/calc';
import AmountCalculator from '../components/AmountCalculator';
import BottomSheet from '../components/BottomSheet';
import { resolveRefundDrafts, type RefundLinkDraft } from '../lib/refunds';
import PaymentMethodPicker from '../components/PaymentMethodPicker';
import { parsePaymentMethod, parseRefundKind, paymentRoleLabel, refundKindName } from '../lib/payment';
import PersonPicker from '../components/PersonPicker';
import RefundLinksEditor from '../components/RefundLinksEditor';
import { personRoleLabel } from '../lib/people';
import type { PaymentMethod, RefundKind } from '../store/types';
import CategoryForm from '../components/CategoryForm';
import PickerTile, { PickerRail } from '../components/PickerTile';
import Button from '../components/ui/Button';

type QuickAddExpenseProps = {
  embedded?: boolean;
  onDone?: () => void;
};

export default function QuickAddExpense({ embedded = false, onDone }: QuickAddExpenseProps) {
  const [searchParams] = useSearchParams();
  const initialAmount = (searchParams.get('amount') ?? '').replace(/[^\d.]/g, '');
  const initialNote =
    searchParams.get('merchant') ??
    searchParams.get('note') ??
    searchParams.get('text') ??
    '';
  const urlTypeParam = searchParams.get('type');
  const urlType =
    urlTypeParam === 'income' || urlTypeParam === 'transfer' ? urlTypeParam : 'expense';
  const urlCategoryId = searchParams.get('categoryId');
  const urlAccountId = searchParams.get('accountId');
  const urlFromAccountId = searchParams.get('fromAccountId');
  const urlToAccountId = searchParams.get('toAccountId');
  const hasPrefill = Boolean(initialAmount);

  const [typeOverride, setTypeOverride] = useState<
    'expense' | 'income' | 'transfer' | null
  >(null);
  const [amount, setAmount] = useState(initialAmount);
  const [note, setNote] = useState(initialNote);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    urlCategoryId,
  );
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(urlAccountId);
  const [selectedFromAccountId, setSelectedFromAccountId] = useState<string | null>(
    urlFromAccountId,
  );
  const [selectedToAccountId, setSelectedToAccountId] = useState<string | null>(
    urlToAccountId,
  );
  const [showKeypad, setShowKeypad] = useState(!hasPrefill);
  const [showCategorySheet, setShowCategorySheet] = useState(false);
  const dispatch = useAppDispatch();
  const [personId, setPersonId] = useState<string | undefined>(
    searchParams.get('personId') ?? undefined,
  );
  const [refundDrafts, setRefundDrafts] = useState<RefundLinkDraft[]>(() => {
    const originalId = searchParams.get('refundOf');
    return originalId ? [{ transactionId: originalId, amount: null }] : [];
  });
  const [refundKind, setRefundKind] = useState<RefundKind>(
    parseRefundKind(searchParams.get('refundKind')) ?? 'refund',
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | undefined>(
    parsePaymentMethod(searchParams.get('paymentMethod')),
  );
  const [dateLocal, setDateLocal] = useState('');
  const [showMore, setShowMore] = useState(
    () => searchParams.has('personId') || searchParams.has('refundOf'),
  );
  const { categories, accounts, settings, transactions, people } = useAppSelector((state) => state.app);
  const navigate = useNavigate();
  const currencySymbol = getCurrencySymbol(settings.currency);

  const type = typeOverride ?? urlType;
  const sortedCategories = useMemo(
    () => sortByUse(categories, transactions, (tx) => tx.categoryId),
    [categories, transactions],
  );
  const lastAccountId = transactions.find((tx) => tx.accountId)?.accountId;
  // A guessed category goes unnoticed, so only suggest one when this name was used before.
  const suggestedCategoryId = useMemo(
    () => findCategoryForNote(note, transactions),
    [note, transactions],
  );
  const activeCategoryId =
    selectedCategoryId ??
    suggestedCategoryId ??
    (categories.length === 1 ? categories[0]!.id : '');
  const activeAccountId = selectedAccountId ?? lastAccountId ?? accounts[0]?.id ?? '';
  const activeFromAccountId = selectedFromAccountId ?? lastAccountId ?? accounts[0]?.id ?? '';
  const activeToAccountId =
    selectedToAccountId ?? accounts.find((a) => a.id !== activeFromAccountId)?.id ?? '';
  const selectedCategory = categories.find((c) => c.id === activeCategoryId);
  const selectedAccount = accounts.find((a) => a.id === activeAccountId);
  const selectedFromAccount = accounts.find((a) => a.id === activeFromAccountId);
  const selectedToAccount = accounts.find((a) => a.id === activeToAccountId);

  const amountResult = evaluateAmount(amount);
  const resolvedNumericAmount = amountResult.ok ? amountResult.value : Number.NaN;
  const amountIsValid = Number.isFinite(resolvedNumericAmount) && resolvedNumericAmount > 0;

  const refund = resolveRefundDrafts({
    drafts: refundDrafts,
    refundAmount: resolvedNumericAmount,
    transactions,
  });
  const refundedName = transactions.find(
    (tx) => tx.id === refundDrafts[0]?.transactionId,
  )?.merchant;
  const defaultRefundNote = refundedName
    ? `${refundKindName(refundKind)}: ${refundedName}`
    : refundKindName(refundKind);
  const refundIsValid = type !== 'income' || refund.valid;

  const canSave =
    amountIsValid &&
    refundIsValid &&
    (type === 'transfer'
      ? Boolean(selectedFromAccount && selectedToAccount) &&
        selectedFromAccount?.id !== selectedToAccount?.id
      : Boolean(selectedAccount) && (type !== 'expense' || Boolean(selectedCategory)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;

    await dispatch(
      addTransaction({
        merchant:
          note.trim() ||
          (type === 'transfer'
            ? 'Transfer'
            : type === 'income'
              ? refundDrafts.length > 0
                ? defaultRefundNote
                : 'Income'
              : (selectedCategory?.name ?? 'Expense')),
        amount:
          type === 'expense'
            ? -Math.abs(resolvedNumericAmount)
            : type === 'income'
              ? Math.abs(resolvedNumericAmount)
              : Math.abs(resolvedNumericAmount),
        icon:
          type === 'transfer'
            ? 'swap_horiz'
            : type === 'income'
              ? 'arrow_downward'
              : (selectedCategory?.icon ?? 'payments'),
        iconColor: type === 'transfer' ? 'primary' : type === 'income' ? 'secondary' : 'white',
        categoryId: type === 'expense' ? selectedCategory?.id : undefined,
        accountId: type === 'transfer' ? undefined : selectedAccount?.id,
        fromAccountId: type === 'transfer' ? selectedFromAccount?.id : undefined,
        toAccountId: type === 'transfer' ? selectedToAccount?.id : undefined,
        type: type as 'expense' | 'income' | 'transfer',
        createdAt: dateLocal ? fromDatetimeLocalValue(dateLocal) : undefined,
        personId:
          type !== 'transfer' && people.some((p) => p.id === personId) ? personId : undefined,
        paymentMethod: type === 'transfer' ? undefined : paymentMethod,
        refundKind: type === 'income' && refund.rows.length > 0 ? refundKind : undefined,
        refundLinks:
          type === 'income' && refund.rows.length > 0
            ? refund.rows.map((row) => ({
                transactionId: row.transactionId,
                amount: row.amount,
              }))
            : undefined,
      }),
    );

    if (onDone) onDone();
    else navigate('/');
  };

  return (
    <div className={embedded ? 'w-full' : 'max-w-md mx-auto w-full'}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-5 short:gap-3">
        <div className="flex p-1 rounded-xl bg-[var(--input-bg)]">
          {(['expense', 'income', 'transfer'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeOverride(t)}
              className={clsx(
                'flex-1 h-10 rounded-lg text-[15px] font-semibold capitalize transition-colors',
                type === t ? 'bg-surface text-fg shadow-card' : 'text-muted',
              )}
            >
              {t}
            </button>
          ))}
        </div>

        {showKeypad ? (
          <AmountCalculator
            value={amount}
            onChange={setAmount}
            onDone={() => setShowKeypad(false)}
            doneLabel="Continue"
            currencySymbol={currencySymbol}
          />
        ) : (
          <>
            <button
              type="button"
              onClick={() => setShowKeypad(true)}
              className="w-full rounded-2xl bg-[var(--input-bg)] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-elevated transition-colors"
            >
              <span className="min-w-0">
                <span className="block text-[2rem] leading-tight font-bold text-fg tabular-nums tracking-tight">
                  <span className="font-medium text-muted text-[0.6em] mr-1.5">
                    {currencySymbol}
                  </span>
                  {amountResult.ok ? formatAmountValue(amountResult.value) : '—'}
                </span>
                {isCalculation(amount) ? (
                  <span className="block text-muted text-[14px] tabular-nums truncate">
                    {formatExpression(amount)}
                  </span>
                ) : null}
              </span>
              <span className="text-brand text-[14px] font-semibold shrink-0">Edit amount</span>
            </button>
            {type === 'expense' ? (
              <div>
                <p className="section-label mb-2">Category</p>
                <PickerRail>
                  {sortedCategories.map((c) => (
                    <PickerTile
                      key={c.id}
                      active={c.id === activeCategoryId}
                      onClick={() => setSelectedCategoryId(c.id)}
                      icon={c.icon}
                      label={c.name}
                    />
                  ))}
                </PickerRail>
                <button
                  type="button"
                  onClick={() => setShowCategorySheet(true)}
                  className="mt-1 h-10 text-brand text-[15px] font-semibold"
                >
                  New category
                </button>
              </div>
            ) : null}

            <label className="flex flex-col gap-2">
              <span className="section-label">
                {type === 'income' ? 'What is it for?' : type === 'transfer' ? 'Note' : 'Where or what?'}
              </span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="input-field"
                placeholder={
                  type === 'income' && refundDrafts.length > 0
                    ? defaultRefundNote
                    : type === 'expense'
                      ? 'Swiggy, petrol, rent'
                      : 'Optional'
                }
              />
            </label>

            {accounts.length === 0 ? (
              <p className="text-muted text-[15px]">Add an account in Settings first.</p>
            ) : type === 'transfer' ? (
              <>
                <div>
                  <p className="section-label mb-2">From</p>
                  <PickerRail>
                    {accounts.map((account) => (
                      <PickerTile
                        key={account.id}
                        active={account.id === activeFromAccountId}
                        onClick={() => setSelectedFromAccountId(account.id)}
                        icon={account.icon}
                        label={account.name}
                      />
                    ))}
                  </PickerRail>
                </div>
                <div>
                  <p className="section-label mb-2">To</p>
                  <PickerRail>
                    {accounts.map((account) => (
                      <PickerTile
                        key={account.id}
                        active={account.id === activeToAccountId}
                        onClick={() => setSelectedToAccountId(account.id)}
                        icon={account.icon}
                        label={account.name}
                      />
                    ))}
                  </PickerRail>
                  {activeFromAccountId === activeToAccountId ? (
                    <p className="text-danger text-[14px] mt-2">Choose two different accounts.</p>
                  ) : null}
                </div>
              </>
            ) : (
              <div>
                <p className="section-label mb-2">{type === 'income' ? 'Into' : 'From'}</p>
                <PickerRail>
                  {accounts.map((account) => (
                    <PickerTile
                      key={account.id}
                      active={account.id === activeAccountId}
                      onClick={() => setSelectedAccountId(account.id)}
                      icon={account.icon}
                      label={account.name}
                    />
                  ))}
                </PickerRail>
              </div>
            )}

            {showMore ? (
              <>
                {type !== 'transfer' ? (
                  <>
                    <PersonPicker
                      label={personRoleLabel(type)}
                      value={personId}
                      onChange={setPersonId}
                    />
                    <PaymentMethodPicker
                      label={paymentRoleLabel(type)}
                      value={paymentMethod}
                      onChange={setPaymentMethod}
                    />
                  </>
                ) : null}
                {type === 'income' ? (
                  <RefundLinksEditor
                    drafts={refundDrafts}
                    resolved={refund}
                    onChange={setRefundDrafts}
                    kind={refundKind}
                    onKindChange={setRefundKind}
                  />
                ) : null}
                <label className="flex flex-col gap-2">
                  <span className="section-label">When</span>
                  <input
                    type="datetime-local"
                    value={dateLocal || toDatetimeLocalValue(new Date().toISOString())}
                    onChange={(e) => setDateLocal(e.target.value)}
                    className="input-field"
                  />
                </label>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowMore(true)}
                className="flex h-11 items-center gap-2 text-brand text-[15px] font-semibold"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">add</span>
                {type === 'transfer'
                  ? 'Change date'
                  : type === 'income'
                    ? 'Person, payment, refund or date'
                    : 'Person, payment or date'}
              </button>
            )}

            <div className="sticky bottom-0 -mx-4 bg-surface px-4 pt-3 pb-1">
              <Button type="submit" size="lg" fullWidth disabled={!canSave}>
                {type === 'expense' && !selectedCategory
                  ? 'Choose a category'
                  : `Save ${type}`}
              </Button>
            </div>
          </>
        )}
      </form>

      <BottomSheet
        open={showCategorySheet}
        title="New category"
        onClose={() => setShowCategorySheet(false)}
      >
        <CategoryForm
          onCreated={(id) => {
            setSelectedCategoryId(id);
            setShowCategorySheet(false);
          }}
          onCancel={() => setShowCategorySheet(false)}
        />
      </BottomSheet>
    </div>
  );
}

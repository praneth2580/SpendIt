import { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { v4 as uuidv4 } from 'uuid';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { addTransaction } from '../store/appSlice';
import { useSearchParams } from 'react-router-dom';
import {
  formatCurrency,
  fromDatetimeLocalValue,
  getCurrencySymbol,
  toDatetimeLocalValue,
} from '../lib/format';
import { findCategoryForNote, getRepeats, sortByUse, type Repeat } from '../lib/usage';
import { evaluateAmount, formatAmountValue, formatExpression, isCalculation } from '../lib/calc';
import { announceSaved } from '../lib/savedToast';
import { useAmountKeys } from '../hooks/useAmountKeys';
import { findSmsTwin } from '../lib/duplicates';
import AmountPad from '../components/AmountPad';
import BottomSheet from '../components/BottomSheet';
import { resolveRefundDrafts, type RefundLinkDraft } from '../lib/refunds';
import PaymentMethodPicker from '../components/PaymentMethodPicker';
import {
  parsePaymentMethod,
  parseRefundKind,
  paymentMethodName,
  paymentRoleLabel,
  refundKindName,
} from '../lib/payment';
import PersonPicker from '../components/PersonPicker';
import RefundLinksEditor from '../components/RefundLinksEditor';
import { personRoleLabel } from '../lib/people';
import type { PaymentMethod, RefundKind } from '../store/types';
import CategoryGrid from '../components/CategoryGrid';
import NameSuggestions from '../components/NameSuggestions';
import ShareEditor from '../components/ShareEditor';
import SplitEditor from '../components/SplitEditor';
import { NO_SHARES, resolveShares, type ShareDraft } from '../lib/debts';
import { resolveSplits, type SplitDraft } from '../lib/splits';
import CategoryForm from '../components/CategoryForm';
import PickerTile, { PickerRail } from '../components/PickerTile';
import Button from '../components/ui/Button';
import TagInput from '../components/TagInput';
import { PhotoButtons } from '../components/ReceiptPhotos';
import { addReceipt } from '../lib/receipts';
import { addTags, takeTags } from '../lib/tags';
import { SALARY_ICON } from '../lib/salary';

/** What the lower half of the screen is showing. */
type Panel =
  | 'pad'
  | 'name'
  | 'account'
  | 'date'
  | 'person'
  | 'method'
  | 'refund'
  | 'split'
  | 'share'
  | 'note';

const TYPES = ['expense', 'income', 'transfer'] as const;

type QuickAddExpenseProps = {
  onClose: () => void;
};

export default function QuickAddExpense({ onClose }: QuickAddExpenseProps) {
  const [searchParams] = useSearchParams();
  const initialAmount = (searchParams.get('amount') ?? '').replace(/[^\d.]/g, '');
  const initialNote =
    searchParams.get('merchant') ?? searchParams.get('note') ?? searchParams.get('text') ?? '';
  const urlTypeParam = searchParams.get('type');
  const urlType =
    urlTypeParam === 'income' || urlTypeParam === 'transfer' ? urlTypeParam : 'expense';
  const urlCategoryId = searchParams.get('categoryId');
  const urlAccountId = searchParams.get('accountId');
  const urlFromAccountId = searchParams.get('fromAccountId');
  const urlToAccountId = searchParams.get('toAccountId');

  const [typeOverride, setTypeOverride] = useState<'expense' | 'income' | 'transfer' | null>(null);
  const [amount, setAmount] = useState(initialAmount);
  const [note, setNote] = useState(initialNote);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(urlCategoryId);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(urlAccountId);
  const [selectedFromAccountId, setSelectedFromAccountId] = useState<string | null>(
    urlFromAccountId,
  );
  const [selectedToAccountId, setSelectedToAccountId] = useState<string | null>(urlToAccountId);
  const [panel, setPanel] = useState<Panel>(() =>
    searchParams.has('refundOf') ? 'refund' : 'pad',
  );
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [failed, setFailed] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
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
  const [splitDrafts, setSplitDrafts] = useState<SplitDraft[]>([]);
  const [shareDraft, setShareDraft] = useState<ShareDraft>(NO_SHARES);
  const [memo, setMemo] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  /** Receipt photos, saved once the transaction is */
  const [photos, setPhotos] = useState<File[]>([]);
  const [salary, setSalary] = useState(false);
  const { categories, accounts, settings, transactions, people } = useAppSelector(
    (state) => state.app,
  );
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
    selectedCategoryId ?? suggestedCategoryId ?? (categories.length === 1 ? categories[0]!.id : '');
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

  const enteredAmount = amountIsValid ? resolvedNumericAmount : undefined;
  // Only a category the person picked; a suggested one would hide other names.
  const pickedCategoryId = type === 'expense' && selectedCategoryId ? selectedCategoryId : undefined;
  const repeats =
    type === 'transfer'
      ? []
      : getRepeats(transactions, type, {
          typed: note,
          amount: enteredAmount,
          categoryId: pickedCategoryId,
          personId,
          paymentMethod,
          // Entries saved without a name are named after their category.
          ignoreNames: ['Income', 'Expense', 'Payment from SMS', ...categories.map((c) => c.name)],
        });

  const calculating = isCalculation(amount);
  const amountText = !calculating
    ? formatExpression(amount) || '0'
    : amountResult.ok
      ? formatAmountValue(amountResult.value)
      : '—';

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

  const share = resolveShares(shareDraft, resolvedNumericAmount);
  const paidBy =
    type === 'expense' ? people.find((p) => p.id === shareDraft.paidById) : undefined;
  // When someone else paid, only your part is your expense.
  const expenseAmount = paidBy ? share.mine : resolvedNumericAmount;
  const split = resolveSplits(splitDrafts, expenseAmount, activeCategoryId);
  const partsAreValid = type !== 'expense' || (!share.error && !split.error);

  const canSave =
    amountIsValid &&
    refundIsValid &&
    partsAreValid &&
    (type === 'transfer'
      ? Boolean(selectedFromAccount && selectedToAccount) &&
        selectedFromAccount?.id !== selectedToAccount?.id
      : Boolean(selectedAccount || paidBy) && (type !== 'expense' || Boolean(selectedCategory)));

  const save = async () => {
    // A ref, because a second tap can land before `saving` has re-rendered.
    if (!canSave || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);

    const id = uuidv4();
    // "Dinner #goa" is named Dinner and tagged goa.
    const named = takeTags(note);
    const allTags = addTags(tags, ...named.tags);
    const merchant =
      named.text ||
      (type === 'transfer'
        ? 'Transfer'
        : type === 'income'
          ? refundDrafts.length > 0
            ? defaultRefundNote
            : salary
              ? 'Salary'
              : 'Income'
          : (selectedCategory?.name ?? 'Expense'));
    const isSalaryIncome = type === 'income' && salary;

    try {
      await dispatch(
        addTransaction({
          id,
          merchant,
          amount:
            type === 'expense'
              ? -Math.abs(expenseAmount)
              : type === 'income'
                ? Math.abs(resolvedNumericAmount)
                : Math.abs(resolvedNumericAmount),
          icon:
            type === 'transfer'
              ? 'swap_horiz'
              : type === 'income'
                ? isSalaryIncome
                  ? SALARY_ICON
                  : 'arrow_downward'
                : (selectedCategory?.icon ?? 'payments'),
          iconColor: type === 'transfer' ? 'primary' : type === 'income' ? 'secondary' : 'white',
          categoryId: type === 'expense' ? selectedCategory?.id : undefined,
          accountId: type === 'transfer' || paidBy ? undefined : selectedAccount?.id,
          fromAccountId: type === 'transfer' ? selectedFromAccount?.id : undefined,
          toAccountId: type === 'transfer' ? selectedToAccount?.id : undefined,
          type: type as 'expense' | 'income' | 'transfer',
          createdAt: dateLocal ? fromDatetimeLocalValue(dateLocal) : undefined,
          personId:
            type !== 'transfer' && people.some((p) => p.id === personId) ? personId : undefined,
          paymentMethod: type === 'transfer' || paidBy ? undefined : paymentMethod,
          splits: type === 'expense' && split.splits.length > 0 ? split.splits : undefined,
          shares: type === 'expense' && share.shares.length > 0 ? share.shares : undefined,
          paidById: paidBy?.id,
          refundKind: type === 'income' && refund.rows.length > 0 ? refundKind : undefined,
          refundLinks:
            type === 'income' && refund.rows.length > 0
              ? refund.rows.map((row) => ({
                  transactionId: row.transactionId,
                  amount: row.amount,
                }))
              : undefined,
          note: memo.trim() || undefined,
          tags: allTags.length > 0 ? allTags : undefined,
          salary: isSalaryIncome || undefined,
        }),
      ).unwrap();
    } catch {
      savingRef.current = false;
      setSaving(false);
      setFailed(true);
      return;
    }
    // The entry is saved either way; a photo can be added again on its page.
    for (const photo of photos) {
      await addReceipt(id, photo).catch((error) => console.warn('[receipts] add failed', error));
    }

    announceSaved({
      id,
      message: `Saved ${formatCurrency(expenseAmount, settings.currency)}, ${merchant}`,
    });
    onClose();
  };

  const { rootRef, press, hasAmount, replaceNext, setReplaceNext } = useAmountKeys({
    value: amount,
    onChange: setAmount,
    onEnter: () => void save(),
  });

  const applyRepeat = (repeat: Repeat) => {
    setNote(repeat.merchant);
    if (!hasAmount) {
      setAmount(String(repeat.amount));
      setReplaceNext(true);
    }
    if (categories.some((c) => c.id === repeat.categoryId)) {
      setSelectedCategoryId(repeat.categoryId!);
    }
    if (accounts.some((a) => a.id === repeat.accountId)) setSelectedAccountId(repeat.accountId!);
    setPersonId(repeat.personId);
    setPaymentMethod(repeat.paymentMethod);
    nameRef.current?.blur();
    setPanel('pad');
  };

  const toggle = (next: Panel) => {
    // The phone keyboard must close before a panel takes its place.
    nameRef.current?.blur();
    setPanel((current) => (current === next ? 'pad' : next));
  };

  const person = people.find((p) => p.id === personId);
  const when = dateLocal ? new Date(dateLocal) : null;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const smsTwin =
    enteredAmount && type !== 'transfer' && !paidBy
      ? findSmsTwin(transactions, { type, amount: enteredAmount, date: when ?? new Date() })
      : undefined;
  const whenLabel =
    !when || when.toDateString() === new Date().toDateString()
      ? 'Today'
      : when.toDateString() === yesterday.toDateString()
        ? 'Yesterday'
        : when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  const saveLabel = !hasAmount
    ? 'Enter an amount'
    : type === 'expense' && !selectedCategory
      ? 'Choose a category'
      : type === 'transfer' && activeFromAccountId === activeToAccountId
        ? 'Choose two different accounts'
        : !partsAreValid
          ? 'Check the parts'
          : `Save ${type}`;

  const accountRail = (label: string, activeId: string, onSelect: (id: string) => void) => (
    <div role="group" aria-label={label}>
      <p className="section-label mb-2">{label}</p>
      <PickerRail>
        {accounts.map((account) => (
          <PickerTile
            key={account.id}
            active={account.id === activeId}
            onClick={() => onSelect(account.id)}
            icon={account.icon}
            label={account.name}
          />
        ))}
      </PickerRail>
    </div>
  );

  const detail = (id: Panel, icon: string, label: string, isSet: boolean) => (
    <button
      type="button"
      aria-expanded={panel === id}
      onClick={() => toggle(id)}
      className={clsx(
        'inline-flex h-12 max-w-[9rem] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[15px] font-medium',
        panel === id ? 'border-brand text-brand' : 'border-border',
        panel !== id && (isSet ? 'text-fg' : 'text-muted'),
      )}
    >
      <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
        {icon}
      </span>
      <span className="truncate">{label}</span>
    </button>
  );

  const noteChip = detail(
    'note',
    'sell',
    tags.length > 0
      ? `#${tags[0]}${tags.length > 1 ? ` +${tags.length - 1}` : ''}`
      : photos.length > 0
        ? 'Receipt'
        : 'Note',
    Boolean(memo.trim() || tags.length > 0 || photos.length > 0),
  );

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className="flex max-h-[97dvh] flex-col outline-none"
      // Keep focus here, so Enter saves instead of pressing the last button again.
      onMouseDown={(event) => {
        if ((event.target as HTMLElement).closest('button')) event.preventDefault();
      }}
    >
      <div
        className={clsx(
          'flex items-center gap-1 px-4 pt-3',
          // Small phones: leave the room above the keyboard to the suggestions.
          panel === 'name' && '[@media(max-height:420px)]:hidden',
        )}
      >
        <div
          className="flex flex-1 rounded-xl bg-[var(--input-bg)] p-1"
          role="group"
          aria-label="Type"
        >
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={type === t}
              onClick={() => {
                setTypeOverride(t);
                setPanel('pad');
              }}
              className={clsx(
                'h-11 flex-1 rounded-lg text-[16px] font-semibold capitalize transition-colors',
                type === t ? 'bg-surface text-fg shadow-card' : 'text-muted',
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-muted"
        >
          <span aria-hidden="true" className="material-symbols-outlined">
            close
          </span>
        </button>
      </div>

      <div className="mx-4 mt-2 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            nameRef.current?.blur();
            setPanel('pad');
          }}
          aria-label={`Amount ${currencySymbol}${amountText}`}
          className="flex min-h-[3.25rem] min-w-0 flex-1 flex-col justify-center text-left"
        >
          {!amountResult.ok || calculating ? (
            <span className="max-w-full truncate text-[14px] text-muted tabular-nums">
              {amountResult.ok ? (
                formatExpression(amount)
              ) : (
                <span className="text-danger">{amountResult.error}</span>
              )}
            </span>
          ) : null}
          <span
            className={clsx(
              'whitespace-nowrap font-semibold tabular-nums leading-tight',
              amountText.length > 10 ? 'text-[1.625rem]' : 'text-[2.5rem]',
              amount ? 'text-fg' : 'text-subtle',
            )}
          >
            <span className="mr-1 text-[0.6em] font-medium text-muted">{currencySymbol}</span>
            <span className={clsx('rounded-lg', replaceNext && 'bg-brand-muted px-1')}>
              {amountText}
            </span>
          </span>
        </button>
        {detail('date', 'calendar_today', whenLabel, true)}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-3 pt-1">
        {type !== 'transfer' && panel !== 'name' && repeats.length > 0 ? (
          <div
            role="group"
            aria-label="Add again"
            className="hide-scrollbar -mx-4 flex shrink-0 gap-2 overflow-x-auto px-4"
          >
            {repeats.map((repeat) => (
              <button
                key={repeat.merchant}
                type="button"
                onClick={() => applyRepeat(repeat)}
                className="h-12 shrink-0 rounded-xl bg-brand-muted px-4 text-[15px] font-medium text-brand tabular-nums"
              >
                {repeat.merchant}
                {hasAmount ? null : (
                  <span className="ml-1.5 text-fg">
                    {formatCurrency(repeat.amount, settings.currency)}
                  </span>
                )}
              </button>
            ))}
          </div>
        ) : null}

        <div className="flex shrink-0 items-center gap-2">
          <input
            ref={nameRef}
            type="text"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            onFocus={() => setPanel('name')}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              if (canSave) void save();
              else {
                event.currentTarget.blur();
                setPanel('pad');
              }
            }}
            enterKeyHint="done"
            autoComplete="off"
            aria-label="Name"
            className="input-field !h-12 min-w-0 flex-1 !py-0"
            placeholder={
              type === 'income' && refundDrafts.length > 0
                ? defaultRefundNote
                : type === 'expense'
                  ? 'Where or what? (optional)'
                  : type === 'income'
                    ? 'What is it for? (optional)'
                    : 'Note (optional)'
            }
          />
          {type !== 'transfer' && selectedAccount && !paidBy
            ? detail('account', selectedAccount.icon, selectedAccount.name, true)
            : null}
        </div>

        {type !== 'transfer' && panel === 'name' && repeats.length > 0 ? (
          <NameSuggestions repeats={repeats} hasAmount={hasAmount} onPick={applyRepeat} />
        ) : null}

        {accounts.length === 0 ? (
          <p className="text-[15px] text-muted">Add an account in Settings first.</p>
        ) : null}

        {type === 'expense' && (panel === 'pad' || panel === 'name') ? (
          <CategoryGrid
            categories={sortedCategories}
            value={activeCategoryId}
            onChange={setSelectedCategoryId}
            onCreate={() => setShowCategorySheet(true)}
          />
        ) : null}

        {type === 'transfer' ? (
          <>
            {accountRail('From', activeFromAccountId, setSelectedFromAccountId)}
            {accountRail('To', activeToAccountId, setSelectedToAccountId)}
          </>
        ) : null}

        {type !== 'transfer' ? (
          <div className="flex shrink-0 flex-wrap gap-2" role="group" aria-label="Details">
            {detail('person', 'person', person?.name ?? 'Person', Boolean(person))}
            {detail(
              'method',
              'payments',
              paymentMethodName(paymentMethod) ?? paymentRoleLabel(type),
              Boolean(paymentMethod),
            )}
            {type === 'expense' ? (
              <>
                {detail(
                  'share',
                  'group',
                  paidBy
                    ? `${paidBy.name} paid`
                    : shareDraft.people.length > 0
                      ? `Shared with ${shareDraft.people.length}`
                      : 'Share',
                  Boolean(paidBy) || shareDraft.people.length > 0,
                )}
                {categories.length > 1
                  ? detail(
                      'split',
                      'call_split',
                      splitDrafts.length > 0 ? `${splitDrafts.length + 1} categories` : 'Split',
                      splitDrafts.length > 0,
                    )
                  : null}
              </>
            ) : null}
            {type === 'income'
              ? detail(
                  'refund',
                  'undo',
                  refundDrafts.length > 0 ? refundKindName(refundKind) : 'Refund',
                  refundDrafts.length > 0,
                )
              : null}
            {type === 'income' ? (
              <button
                type="button"
                aria-pressed={salary}
                onClick={() => setSalary((on) => !on)}
                className={clsx(
                  'inline-flex h-12 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[15px] font-medium',
                  salary ? 'border-success bg-success-muted text-success' : 'border-border text-muted',
                )}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">{SALARY_ICON}</span>
                Salary
              </button>
            ) : null}
            {noteChip}
          </div>
        ) : (
          <div className="flex shrink-0 flex-wrap gap-2" role="group" aria-label="Details">
            {noteChip}
          </div>
        )}

        {panel === 'note' ? (
          <div className="flex flex-col gap-4">
            <div>
              <label className="section-label mb-2 block" htmlFor="quick-note">
                Note
              </label>
              <textarea
                id="quick-note"
                value={memo}
                onChange={(event) => setMemo(event.target.value)}
                rows={2}
                className="input-field !h-auto py-3"
                placeholder="Anything to remember about it"
              />
            </div>
            <TagInput value={tags} onChange={setTags} />
            <div>
              <p className="section-label mb-2">Receipt</p>
              <PhotoButtons onFiles={(files) => setPhotos((current) => [...current, ...files])} />
              {photos.length > 0 ? (
                <p className="mt-2 flex items-center gap-2 text-[14px] text-fg">
                  {photos.length === 1 ? '1 photo' : `${photos.length} photos`} added
                  <button
                    type="button"
                    onClick={() => setPhotos([])}
                    className="py-1 text-[14px] font-semibold text-brand"
                  >
                    Remove
                  </button>
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {panel === 'account' && type !== 'transfer'
          ? accountRail(type === 'income' ? 'Into' : 'From', activeAccountId, (id) => {
              setSelectedAccountId(id);
              setPanel('pad');
            })
          : null}
        {panel === 'date' ? (
          <div role="group" aria-label="When" className="flex flex-wrap items-center gap-2">
            <PickerTile
              active={whenLabel === 'Today'}
              icon="today"
              label="Today"
              onClick={() => {
                setDateLocal('');
                setPanel('pad');
              }}
            />
            <PickerTile
              active={whenLabel === 'Yesterday'}
              icon="history"
              label="Yesterday"
              onClick={() => {
                setDateLocal(toDatetimeLocalValue(yesterday.toISOString()));
                setPanel('pad');
              }}
            />
            <input
              type="datetime-local"
              aria-label="Date and time"
              value={dateLocal || toDatetimeLocalValue(new Date().toISOString())}
              onChange={(event) => setDateLocal(event.target.value)}
              className="input-field"
            />
          </div>
        ) : null}
        {panel === 'person' && type !== 'transfer' ? (
          <PersonPicker
            label={personRoleLabel(type)}
            value={personId}
            onChange={(id) => {
              setPersonId(id);
              setPanel('pad');
            }}
          />
        ) : null}
        {panel === 'method' && type !== 'transfer' ? (
          <PaymentMethodPicker
            label={paymentRoleLabel(type)}
            value={paymentMethod}
            onChange={(method) => {
              setPaymentMethod(method);
              setPanel('pad');
            }}
          />
        ) : null}
        {type === 'expense' && panel === 'share' ? (
          <ShareEditor draft={shareDraft} onChange={setShareDraft} resolved={share} />
        ) : null}
        {type === 'expense' &&
        (panel === 'split' || (splitDrafts.length > 0 && split.error && amountIsValid)) ? (
          <SplitEditor
            drafts={splitDrafts}
            onChange={setSplitDrafts}
            mainCategoryId={activeCategoryId}
            rest={split.rest}
            error={amountIsValid ? split.error : undefined}
          />
        ) : null}
        {type === 'income' && (panel === 'refund' || !refundIsValid) ? (
          <RefundLinksEditor
            drafts={refundDrafts}
            resolved={refund}
            onChange={setRefundDrafts}
            kind={refundKind}
            onKindChange={setRefundKind}
          />
        ) : null}
      </div>

      <div className="shrink-0 border-t border-border px-4 pb-3 pt-2">
        {panel === 'pad' ? (
          <AmountPad
            value={amount}
            hasAmount={hasAmount}
            press={press}
            onReplace={(next) => {
              setAmount(next);
              setReplaceNext(false);
            }}
          />
        ) : null}
        {smsTwin ? (
          <p role="status" className="pt-2 text-[14px] text-fg">
            {formatCurrency(Math.abs(smsTwin.amount), settings.currency)}, {smsTwin.merchant} was
            already added from a message.
          </p>
        ) : null}
        {failed ? (
          <p role="alert" className="pt-2 text-[14px] text-danger">
            That didn’t save. Check that the device has free storage, then try again.
          </p>
        ) : null}
        <Button
          size="lg"
          fullWidth
          className="mt-2 !h-14 short:!h-12 !text-[17px]"
          disabled={!canSave || saving}
          onClick={() => void save()}
        >
          {saveLabel}
        </Button>
      </div>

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

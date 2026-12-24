import { useState } from 'react';
import BottomSheet from './BottomSheet';
import CategoryGrid from './CategoryGrid';
import NameSuggestions from './NameSuggestions';
import PickerTile, { PickerRail } from './PickerTile';
import Button from './ui/Button';
import { formatCurrency } from '../lib/format';
import { announcePayment, ignorePayment, savePayment } from '../lib/smsImport';
import { findCategoryForNote, getRepeats, sortByUse } from '../lib/usage';
import { useAppSelector } from '../store/hooks';
import type { PendingUpiImport } from '../store/types';

/** Asks what a payment was for when its message arrives while the app is open. */
export default function UpiImportSheet() {
  const payment = useAppSelector((state) => state.app.pendingUpiImport);
  return payment ? <PaymentSheet key={payment.id} payment={payment} /> : null;
}

function PaymentSheet({ payment }: { payment: PendingUpiImport }) {
  const { settings, categories, accounts, transactions } = useAppSelector((state) => state.app);
  const [name, setName] = useState(payment.name);
  const [typing, setTyping] = useState(false);
  const [pickedCategoryId, setPickedCategoryId] = useState(payment.categoryId);
  const [accountId, setAccountId] = useState(payment.accountId);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const expense = payment.type === 'expense';
  const amount = formatCurrency(payment.amount, settings.currency);
  const categoryId = pickedCategoryId ?? findCategoryForNote(name, transactions) ?? '';
  const repeats = typing || !name
    ? getRepeats(transactions, payment.type, {
        typed: name,
        amount: payment.amount,
        categoryId: pickedCategoryId,
        ignoreNames: ['Income', 'Expense', 'Payment from SMS', ...categories.map((c) => c.name)],
        limit: 3,
      })
    : [];

  const run = async (action: () => Promise<void>) => {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    try {
      await action();
    } catch {
      setSaving(false);
      setFailed(true);
    }
  };

  const save = () =>
    run(async () => {
      const details = { ...payment, name: name.trim(), categoryId: categoryId || undefined, accountId };
      const corrected =
        details.name !== payment.smsName || details.categoryId !== payment.categoryId;
      await savePayment(details, corrected && Boolean(details.name));
      announcePayment(details);
    });

  return (
    // Closing still saves it: the money was spent either way, and the message offers Undo.
    <BottomSheet
      open
      title={expense ? `${amount} spent` : `${amount} received`}
      onClose={() => void save()}
    >
      <form
        className="flex flex-col gap-4 px-4 pb-4 pt-1"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label className="flex flex-col gap-2">
          <span className="text-[15px] font-medium text-fg">
            {expense ? 'What was it for?' : 'Who or what was it from?'}
          </span>
          <input
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setTyping(true);
            }}
            enterKeyHint="done"
            autoComplete="off"
            className="input-field !h-12 !py-0"
            placeholder="Name"
          />
        </label>

        {payment.smsName && payment.name !== payment.smsName && !typing ? (
          <p className="-mt-2 text-[14px] text-muted">
            The bank calls it {payment.smsName}. You named it {payment.name} before.
          </p>
        ) : null}

        {repeats.length > 0 ? (
          <NameSuggestions
            repeats={repeats}
            hasAmount
            onPick={(repeat) => {
              setName(repeat.merchant);
              setTyping(false);
              if (categories.some((c) => c.id === repeat.categoryId)) {
                setPickedCategoryId(repeat.categoryId);
              }
            }}
          />
        ) : null}

        {expense ? (
          <CategoryGrid
            categories={sortByUse(categories, transactions, (tx) => tx.categoryId)}
            value={categoryId}
            onChange={setPickedCategoryId}
          />
        ) : null}

        {accounts.length > 1 ? (
          <div role="group" aria-label="Account">
            <p className="section-label mb-2">{expense ? 'Paid from' : 'Received in'}</p>
            <PickerRail>
              {accounts.map((account) => (
                <PickerTile
                  key={account.id}
                  active={account.id === accountId}
                  onClick={() => setAccountId(account.id)}
                  icon={account.icon}
                  label={account.name}
                />
              ))}
            </PickerRail>
          </div>
        ) : null}

        <details className="text-[14px] text-muted">
          <summary className="flex min-h-11 cursor-pointer items-center">Show the message</summary>
          <p className="break-words pb-1">{payment.body}</p>
        </details>

        {failed ? (
          <p role="alert" className="text-[14px] text-danger">
            That didn’t save. Check that the device has free storage, then try again.
          </p>
        ) : null}

        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="lg"
            className="shrink-0"
            disabled={saving}
            onClick={() => void run(() => ignorePayment(payment))}
          >
            Don’t add
          </Button>
          <Button type="submit" size="lg" fullWidth disabled={saving}>
            Save
          </Button>
        </div>
      </form>
    </BottomSheet>
  );
}

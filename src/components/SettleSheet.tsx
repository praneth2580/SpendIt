import { useState } from 'react';
import {
  buildSettlement,
  findSettlementCandidates,
  type PersonDebt,
} from '../lib/debts';
import { cleanAmount, formatCurrency, formatTransactionDate } from '../lib/format';
import { roundMoney } from '../lib/refunds';
import { addTransaction, updateTransaction } from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import type { Person, Transaction } from '../store/types';
import PickerTile, { PickerRail } from './PickerTile';
import Button from './ui/Button';

type SettleSheetProps = { person: Person; debt: PersonDebt; onDone: () => void };

/** Records that one of you paid the other back. */
export default function SettleSheet({ person, debt, onDone }: SettleSheetProps) {
  const dispatch = useAppDispatch();
  const { transactions, accounts, settings } = useAppSelector((state) => state.app);
  const theyPay = debt.balance > 0;
  const most = Math.abs(debt.balance);
  const [text, setText] = useState(String(most));
  const [accountId, setAccountId] = useState(
    transactions.find((tx) => tx.accountId)?.accountId ?? accounts[0]?.id ?? '',
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const money = (value: number) => formatCurrency(value, settings.currency);

  const amount = roundMoney(Number.parseFloat(text) || 0);
  const valid = most === 0 || (amount > 0 && amount <= most && Boolean(accountId));
  const candidates = most > 0 ? findSettlementCandidates(transactions, person, debt) : [];

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await action();
      onDone();
    } catch {
      setBusy(false);
      setFailed(true);
    }
  };

  const save = () =>
    run(async () => {
      const entries = buildSettlement({
        person,
        debt,
        amount: most === 0 ? 0 : amount,
        accountId,
        transactions,
      });
      for (const entry of entries) await dispatch(addTransaction(entry)).unwrap();
    });

  /** The money is already in the app, so it only needs to know what it was for. */
  const linkExisting = (tx: Transaction) =>
    run(async () => {
      const paid = Math.abs(tx.amount);
      const entries = buildSettlement({ person, debt, amount: paid, accountId, transactions });
      const settling = entries.pop()!;
      for (const entry of entries) await dispatch(addTransaction(entry)).unwrap();
      await dispatch(
        updateTransaction(
          theyPay
            ? {
                ...tx,
                personId: person.id,
                refundKind: settling.refundKind,
                refundLinks: settling.refundLinks,
              }
            : {
                ...tx,
                type: 'transfer',
                amount: paid,
                icon: settling.icon,
                iconColor: settling.iconColor,
                personId: person.id,
                settlesDebt: true,
                fromAccountId: tx.accountId,
                accountId: undefined,
                categoryId: undefined,
                splits: undefined,
              },
        ),
      ).unwrap();
    });

  return (
    <form
      className="flex flex-col gap-5 px-4 pb-5 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) void save();
      }}
    >
      {debt.owed > 0 && debt.owing > 0 ? (
        <p className="text-muted text-[15px]">
          {person.name} owes you {money(debt.owed)} and you owe {money(debt.owing)}.{' '}
          {most === 0
            ? 'That cancels out, so no one has to pay.'
            : `That leaves ${money(most)} for ${theyPay ? person.name : 'you'} to pay.`}
        </p>
      ) : null}

      {candidates.length > 0 ? (
        <div>
          <p className="section-label mb-1">Already in your activity?</p>
          <ul>
            {candidates.map((tx) => (
              <li key={tx.id} className="flex items-center gap-3 py-1.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-fg text-[15px]">{tx.merchant}</span>
                  <span className="block text-muted text-[14px]">
                    {money(Math.abs(tx.amount))}, {formatTransactionDate(tx.createdAt)}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void linkExisting(tx)}
                >
                  Use this
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {most > 0 ? (
        <>
          <label className="flex flex-col gap-2">
            <span className="text-fg text-[15px] font-medium">
              {theyPay ? `${person.name} paid you` : `You paid ${person.name}`}
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={text}
              onChange={(event) => setText(cleanAmount(event.target.value))}
              className="input-field tabular-nums"
            />
            {amount > most ? (
              <span className="text-danger text-[14px]">At most {money(most)} is owed.</span>
            ) : null}
          </label>
          <div role="group" aria-label="Account">
            <p className="section-label mb-2">{theyPay ? 'Into' : 'From'}</p>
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
        </>
      ) : null}

      {failed ? (
        <p role="alert" className="text-danger text-[14px]">
          That didn’t save. Check that the device has free storage, then try again.
        </p>
      ) : null}
      <Button type="submit" size="lg" fullWidth disabled={!valid || busy}>
        {most === 0 ? 'Mark as settled' : 'Save payment'}
      </Button>
    </form>
  );
}

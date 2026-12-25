import { useState } from 'react';
import clsx from 'clsx';
import { useAppDispatch } from '../store/hooks';
import { addAccount, updateAccount } from '../store/appSlice';
import type { Account } from '../store/types';
import { BANKS, bankAccountName, getBank } from '../lib/banks';
import { ACCOUNT_TYPE_OPTIONS, COLOR_OPTIONS } from '../lib/seed';
import { categoryStyles } from '../lib/styles';
import Button from './ui/Button';

type AccountFormProps = {
  /** Changes this account instead of making a new one */
  account?: Account;
  onCreated?: (accountId: string) => void;
  onSaved?: () => void;
  onCancel?: () => void;
};

export default function AccountForm({ account, onCreated, onSaved, onCancel }: AccountFormProps) {
  const dispatch = useAppDispatch();
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<Account['type']>(account?.type ?? 'checking');
  const [bankId, setBankId] = useState(account?.bankId ?? '');
  const [startingBalance, setStartingBalance] = useState(String(account?.startingBalance ?? 0));
  const [color, setColor] = useState<Account['color']>(account?.color ?? 'primary');
  const [saving, setSaving] = useState(false);

  const selectedType = ACCOUNT_TYPE_OPTIONS.find((option) => option.value === type);

  /** Fills in the bank's name unless one was typed. */
  const pickBank = (id: string) => {
    const bank = getBank(id);
    const before = getBank(bankId);
    const nextType = bank?.card ? 'credit' : type === 'cash' ? 'savings' : type;
    if (bank && (!name.trim() || (before && name === bankAccountName(before, type === 'credit')))) {
      setName(bankAccountName(bank, nextType === 'credit'));
    }
    setBankId(id);
    setType(nextType);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const parsedBalance = Number.parseFloat(startingBalance);
    if (!trimmedName || !Number.isFinite(parsedBalance)) return;

    setSaving(true);
    const details = {
      name: trimmedName,
      type,
      icon: selectedType?.icon ?? 'account_balance',
      color,
      startingBalance: parsedBalance,
      bankId: type === 'cash' ? undefined : bankId || undefined,
    };
    if (account) {
      const typedStart = details.startingBalance !== account.startingBalance;
      // A starting balance typed by hand wins over the one a bank message would set.
      await dispatch(
        updateAccount({ ...account, ...details, matchBankBalance: typedStart ? undefined : account.matchBankBalance }),
      );
      setSaving(false);
      onSaved?.();
      return;
    }
    const result = await dispatch(addAccount(details));
    setSaving(false);

    if (addAccount.fulfilled.match(result)) {
      onCreated?.(result.payload.accountId);
      setName('');
      setStartingBalance('0');
      setType('checking');
      setBankId('');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-4 pt-0">
      <div className="flex flex-col gap-2">
        <label htmlFor="account-name" className="text-fg text-[14px] font-medium">
          Account name
        </label>
        <input
          id="account-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Main Checking"
          className="input-field"
        />
      </div>

      {type === 'cash' ? null : (
        <div className="flex flex-col gap-2">
          <label htmlFor="account-bank" className="text-fg text-[14px] font-medium">
            Bank
          </label>
          <select
            id="account-bank"
            value={bankId}
            onChange={(event) => pickBank(event.target.value)}
            className="input-field"
          >
            <option value="">None</option>
            {BANKS.map((bank) => (
              <option key={bank.id} value={bank.id}>
                {bank.name}
              </option>
            ))}
          </select>
          <p className="text-muted text-[13px]">Payment texts from this bank go to this account.</p>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <span className="text-fg text-[14px] font-medium">Type</span>
        <div className="grid grid-cols-2 gap-2">
          {ACCOUNT_TYPE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setType(option.value)}
              className={clsx(
                'py-3 rounded-2xl border flex flex-col items-center gap-1 transition-colors',
                type === option.value
                  ? 'border-brand/40 bg-brand-muted'
                  : 'border-border bg-surface-2 hover:bg-elevated',
              )}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-muted">
                {option.icon}
              </span>
              <span className="text-[13px] text-fg font-medium">{option.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="account-balance" className="text-fg text-[14px] font-medium">
          Starting balance
        </label>
        <input
          id="account-balance"
          type="number"
          step="0.01"
          value={startingBalance}
          onChange={(event) => setStartingBalance(event.target.value)}
          className="input-field"
        />
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-fg text-[14px] font-medium">Accent</span>
        <div className="flex gap-2">
          {COLOR_OPTIONS.map((option) => {
            const styles = categoryStyles[option];
            return (
              <button
                key={option}
                type="button"
                onClick={() => setColor(option)}
                className={clsx(
                  'flex-1 py-2 rounded-xl border text-[13px] font-medium capitalize transition-colors',
                  color === option
                    ? `${styles.border} ${styles.bg} text-fg`
                    : 'border-border text-muted hover:bg-surface-2',
                )}
              >
                {option}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex gap-2 pt-2">
        {onCancel ? (
          <Button type="button" variant="secondary" fullWidth onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" fullWidth disabled={saving || !name.trim()}>
          {saving ? 'Saving...' : account ? 'Save' : 'Create account'}
        </Button>
      </div>
    </form>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import AccountForm from '../components/AccountForm';
import BottomSheet from '../components/BottomSheet';
import PageHeader from '../components/PageHeader';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { findBankOfAccount } from '../lib/banks';
import { formatCurrency } from '../lib/format';
import { ACCOUNT_TYPE_OPTIONS } from '../lib/seed';
import { useAppSelector } from '../store/hooks';
import type { Account } from '../store/types';

/** "Savings · HDFC Bank", leaving out a bank the name already says. */
function describe(account: Account): string {
  const type = ACCOUNT_TYPE_OPTIONS.find((t) => t.value === account.type)?.label ?? '';
  const bank = findBankOfAccount(account);
  if (!bank || account.name.toLowerCase().includes(bank.short.toLowerCase())) return type;
  return `${type} · ${bank.name}`;
}

export default function AccountsSettings() {
  const { accounts, settings, user } = useAppSelector((state) => state.app);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Accounts"
        back={{ to: '/settings', label: 'Back to settings' }}
        actions={
          <Button size="sm" onClick={() => setAdding(true)}>
            Add account
          </Button>
        }
      />
      <Card padding="none" className="p-2">
        {accounts.map((account) => (
          <div key={account.id} className="flex items-center gap-1">
            <Link
              to={`/transactions?acc=${account.id}`}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-3 hover:bg-surface-2"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-muted">{account.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-fg text-[16px] font-medium truncate">{account.name}</span>
                <span className="block text-muted text-[14px] truncate">{describe(account)}</span>
              </span>
              <span className="text-fg text-[16px] font-semibold tabular-nums">
                {formatCurrency(account.balance, settings.currency, {
                  showSign: account.balance < 0,
                })}
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setEditing(account)}
              aria-label={`Edit ${account.name}`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-2"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">edit</span>
            </button>
          </div>
        ))}
        <p className="mx-2 mt-1 flex justify-between border-t border-border py-3 text-[16px]">
          <span className="text-muted">Total</span>
          <span className="text-fg font-semibold tabular-nums">
            {formatCurrency(user.totalNetWorth, settings.currency)}
          </span>
        </p>
      </Card>
      <BottomSheet open={adding} title="Add account" onClose={() => setAdding(false)}>
        <AccountForm onCreated={() => setAdding(false)} onCancel={() => setAdding(false)} />
      </BottomSheet>
      <BottomSheet open={editing !== null} title="Edit account" onClose={() => setEditing(null)}>
        {editing ? (
          <AccountForm
            key={editing.id}
            account={editing}
            onSaved={() => setEditing(null)}
            onCancel={() => setEditing(null)}
          />
        ) : null}
      </BottomSheet>
    </div>
  );
}

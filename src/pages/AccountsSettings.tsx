import { useState } from 'react';
import { Link } from 'react-router-dom';
import AccountForm from '../components/AccountForm';
import BottomSheet from '../components/BottomSheet';
import PageHeader from '../components/PageHeader';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { formatCurrency } from '../lib/format';
import { ACCOUNT_TYPE_OPTIONS } from '../lib/seed';
import { useAppSelector } from '../store/hooks';

export default function AccountsSettings() {
  const { accounts, settings, user } = useAppSelector((state) => state.app);
  const [adding, setAdding] = useState(false);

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
          <Link
            key={account.id}
            to={`/transactions?acc=${account.id}`}
            className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-surface-2"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-muted">{account.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-fg text-[16px] font-medium truncate">{account.name}</span>
              <span className="block text-muted text-[14px]">
                {ACCOUNT_TYPE_OPTIONS.find((t) => t.value === account.type)?.label}
              </span>
            </span>
            <span className="text-fg text-[16px] font-semibold tabular-nums">
              {formatCurrency(account.balance, settings.currency, {
                showSign: account.balance < 0,
              })}
            </span>
          </Link>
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
    </div>
  );
}

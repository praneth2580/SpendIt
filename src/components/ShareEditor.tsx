import { useMemo, useState } from 'react';
import type { ResolvedShares, ShareDraft } from '../lib/debts';
import { cleanAmount, formatCurrency } from '../lib/format';
import { sortByUse } from '../lib/usage';
import { useAppSelector } from '../store/hooks';
import BottomSheet from './BottomSheet';
import PersonForm from './PersonForm';
import PickerTile, { PickerRail } from './PickerTile';

type ShareEditorProps = {
  draft: ShareDraft;
  onChange: (draft: ShareDraft) => void;
  resolved: ResolvedShares;
  /** Off when editing: a saved expense keeps who paid */
  canChangePayer?: boolean;
};

/** Who shares an expense, and what each of them owes. */
export default function ShareEditor({
  draft,
  onChange,
  resolved,
  canChangePayer = true,
}: ShareEditorProps) {
  const { people, transactions, settings } = useAppSelector((state) => state.app);
  const [adding, setAdding] = useState(false);
  const sorted = useMemo(
    () => sortByUse(people, transactions, (tx) => tx.shares?.[0]?.personId ?? tx.personId),
    [people, transactions],
  );
  const payer = people.find((p) => p.id === draft.paidById);
  const setAmount = (id: string, raw: string) => {
    const custom = { ...draft.custom };
    // An empty field goes back to an equal part.
    if (raw) custom[id] = cleanAmount(raw);
    else delete custom[id];
    onChange({ ...draft, custom });
  };
  const toggle = (id: string) => {
    const custom = { ...draft.custom };
    delete custom[id];
    onChange({
      ...draft,
      custom,
      people: draft.people.includes(id)
        ? draft.people.filter((other) => other !== id)
        : [...draft.people, id],
    });
  };

  const amountRow = (id: string, label: string, amount: number) => (
    <label key={id} className="flex items-center gap-3">
      <span className="min-w-0 flex-1 truncate text-fg text-[15px]">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        aria-label={`Amount for ${label}`}
        value={draft.custom[id] ?? ''}
        placeholder={String(amount)}
        onChange={(event) => setAmount(id, event.target.value)}
        className="input-field !w-28 text-right tabular-nums"
      />
    </label>
  );

  return (
    <div role="group" aria-label="Share with people" className="flex flex-col gap-4">
      {canChangePayer && people.length > 0 ? (
        <div role="group" aria-label="Who paid">
          <p className="section-label mb-2">Who paid?</p>
          <PickerRail>
            <PickerTile
              active={!payer}
              icon="account_circle"
              label="Me"
              onClick={() => onChange({ ...draft, paidById: undefined, custom: {} })}
            />
            {sorted.map((p) => (
              <PickerTile
                key={p.id}
                active={p.id === draft.paidById}
                icon="person"
                label={p.name}
                onClick={() =>
                  onChange({
                    paidById: p.id,
                    people: draft.people.filter((id) => id !== p.id),
                    custom: {},
                  })
                }
              />
            ))}
          </PickerRail>
        </div>
      ) : null}

      <div role="group" aria-label="Shared with">
        <p className="section-label mb-2">{payer ? 'Who else shared it?' : 'Share with'}</p>
        <PickerRail>
          {sorted
            .filter((p) => p.id !== draft.paidById)
            .map((p) => (
              <PickerTile
                key={p.id}
                active={draft.people.includes(p.id)}
                icon={draft.people.includes(p.id) ? 'check' : 'person'}
                label={p.name}
                onClick={() => toggle(p.id)}
              />
            ))}
        </PickerRail>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-1 h-10 text-brand text-[15px] font-semibold"
        >
          New person
        </button>
      </div>

      {payer ? (
        <div className="flex flex-col gap-2">
          {amountRow('me', 'Your part', resolved.mine)}
          <p className="text-muted text-[14px]">
            Only your part counts as your spending. You owe it to {payer.name}.
          </p>
        </div>
      ) : draft.people.length > 0 ? (
        <div className="flex flex-col gap-2">
          {resolved.shares.map((share) =>
            amountRow(
              share.personId,
              `${people.find((p) => p.id === share.personId)?.name ?? 'Someone'} owes you`,
              share.amount,
            ),
          )}
          <p className="text-muted text-[14px] tabular-nums">
            Your part is {formatCurrency(Math.max(0, resolved.mine), settings.currency)}. The whole
            amount counts as spending until they pay you back.
          </p>
        </div>
      ) : null}
      {resolved.error ? <p className="text-danger text-[14px]">{resolved.error}</p> : null}

      <BottomSheet open={adding} title="New person" onClose={() => setAdding(false)}>
        <PersonForm
          onSaved={(id) => {
            onChange({ ...draft, people: [...draft.people, id] });
            setAdding(false);
          }}
          onCancel={() => setAdding(false)}
        />
      </BottomSheet>
    </div>
  );
}

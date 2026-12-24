import { useState } from 'react';
import { useAppDispatch } from '../store/hooks';
import { upsertPerson } from '../store/appSlice';
import type { Person } from '../store/types';
import { parseAliases } from '../lib/people';
import Button from './ui/Button';

type PersonFormProps = {
  person?: Person;
  onSaved: (personId: string) => void;
  onCancel: () => void;
};

/** Not a <form>: it opens on top of transaction forms, and submit events would bubble to them. */
export default function PersonForm({ person, onSaved, onCancel }: PersonFormProps) {
  const dispatch = useAppDispatch();
  const [name, setName] = useState(person?.name ?? '');
  const [aliases, setAliases] = useState(person?.aliases?.join(', ') ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      const result = await dispatch(
        upsertPerson({ id: person?.id, name, aliases: parseAliases(aliases) }),
      ).unwrap();
      onSaved(result.personId);
    } catch (e) {
      setError((e as { message?: string }).message ?? 'Could not save this person.');
      setSaving(false);
    }
  };

  const saveOnEnter = (event: React.KeyboardEvent) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void save();
  };

  return (
    <div className="flex flex-col gap-4 p-4 pt-0">
      <label className="flex flex-col gap-2">
        <span className="text-fg text-[13px] font-medium">Name</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={saveOnEnter}
          placeholder="e.g. Akka"
          className="input-field"
          autoFocus
        />
      </label>
      <label className="flex flex-col gap-2">
        <span className="text-fg text-[13px] font-medium">Other names (optional)</span>
        <input
          value={aliases}
          onChange={(event) => setAliases(event.target.value)}
          onKeyDown={saveOnEnter}
          placeholder="Bank name, nickname"
          className="input-field"
        />
        <span className="text-subtle text-[12px]">
          Separate with commas. Search finds this person by any of these names.
        </span>
      </label>
      {error ? <p className="text-danger text-[12px]">{error}</p> : null}
      <div className="flex gap-2 pt-2">
        <Button variant="secondary" fullWidth onClick={onCancel}>
          Cancel
        </Button>
        <Button fullWidth disabled={saving || !name.trim()} onClick={() => void save()}>
          {saving ? 'Saving…' : person ? 'Save' : 'Add person'}
        </Button>
      </div>
    </div>
  );
}

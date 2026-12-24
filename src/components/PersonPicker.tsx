import { useMemo, useState } from 'react';
import { useAppSelector } from '../store/hooks';
import { sortByUse } from '../lib/usage';
import BottomSheet from './BottomSheet';
import PersonForm from './PersonForm';
import PickerTile, { PickerRail } from './PickerTile';

type PersonPickerProps = {
  label: string;
  value: string | undefined;
  onChange: (personId: string | undefined) => void;
};

export default function PersonPicker({ label, value, onChange }: PersonPickerProps) {
  const { people, transactions } = useAppSelector((state) => state.app);
  const sorted = useMemo(
    () => sortByUse(people, transactions, (tx) => tx.personId),
    [people, transactions],
  );
  const [showNew, setShowNew] = useState(false);

  return (
    <div>
      <p className="section-label mb-2">
        {label} <span className="font-normal normal-case">(optional)</span>
      </p>
      <PickerRail>
        {sorted.map((person) => (
          <PickerTile
            key={person.id}
            active={person.id === value}
            onClick={() => onChange(person.id === value ? undefined : person.id)}
            icon="person"
            label={person.name}
          />
        ))}
      </PickerRail>
      <button
        type="button"
        onClick={() => setShowNew(true)}
        className="mt-1 h-10 text-brand text-[15px] font-semibold"
      >
        New person
      </button>
      <BottomSheet open={showNew} title="New person" onClose={() => setShowNew(false)}>
        <PersonForm
          onSaved={(id) => {
            onChange(id);
            setShowNew(false);
          }}
          onCancel={() => setShowNew(false)}
        />
      </BottomSheet>
    </div>
  );
}

import { useState } from 'react';
import { useAppSelector } from '../store/hooks';
import BottomSheet from './BottomSheet';
import PersonForm from './PersonForm';
import PickerTile, { PickerRail } from './PickerTile';
import { pickerTileClass } from './pickerTileClass';

type PersonPickerProps = {
  label: string;
  value: string | undefined;
  onChange: (personId: string | undefined) => void;
};

export default function PersonPicker({ label, value, onChange }: PersonPickerProps) {
  const people = useAppSelector((state) => state.app.people);
  const [showNew, setShowNew] = useState(false);

  return (
    <div>
      <p className="section-label mb-2">
        {label} <span className="font-normal normal-case">(optional)</span>
      </p>
      <PickerRail>
        <button
          type="button"
          onClick={() => setShowNew(true)}
          className={pickerTileClass(
            false,
            'border-dashed !border-border bg-transparent text-brand hover:bg-brand-muted/50',
          )}
        >
          <span className="material-symbols-outlined text-[22px]">person_add</span>
          <span className="text-[11px] font-medium">New</span>
        </button>
        {people.map((person) => (
          <PickerTile
            key={person.id}
            active={person.id === value}
            onClick={() => onChange(person.id === value ? undefined : person.id)}
            icon="person"
            label={person.name}
          />
        ))}
      </PickerRail>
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

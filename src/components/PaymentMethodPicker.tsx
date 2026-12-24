import type { PaymentMethod } from '../store/types';
import { PAYMENT_METHODS } from '../lib/payment';
import PickerTile, { PickerRail } from './PickerTile';

type PaymentMethodPickerProps = {
  label: string;
  value: PaymentMethod | undefined;
  onChange: (method: PaymentMethod | undefined) => void;
};

export default function PaymentMethodPicker({ label, value, onChange }: PaymentMethodPickerProps) {
  return (
    <div>
      <p className="section-label mb-2">
        {label} <span className="font-normal normal-case">(optional)</span>
      </p>
      <PickerRail>
        {PAYMENT_METHODS.map((method) => (
          <PickerTile
            key={method.id}
            active={method.id === value}
            onClick={() => onChange(method.id === value ? undefined : method.id)}
            icon={method.icon}
            label={method.label}
          />
        ))}
      </PickerRail>
    </div>
  );
}

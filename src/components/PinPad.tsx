import clsx from 'clsx';
import { useEffect } from 'react';

type PinPadProps = {
  value: string;
  onChange: (value: string) => void;
  /** Dots to show; more digits can't be typed */
  length: number;
  /** Shown instead of the empty key left of 0, e.g. fingerprint */
  extraKey?: { icon: string; label: string; onPress: () => void };
  error?: string | null;
  disabled?: boolean;
  /** Sitting on a card or sheet rather than the page, so keys need a different shade to show */
  onSurface?: boolean;
};

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export default function PinPad({ value, onChange, length, extraKey, error, disabled, onSurface = false }: PinPadProps) {
  const press = (digit: string) => {
    if (!disabled && value.length < length) onChange(value + digit);
  };
  const back = () => {
    if (!disabled) onChange(value.slice(0, -1));
  };

  // A computer keyboard works too.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (/^\d$/.test(event.key)) press(event.key);
      else if (event.key === 'Backspace') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Round keys the size of a phone dialler's, shrinking only on very short screens.
  const shape =
    'flex h-[min(5.25rem,12dvh)] w-[min(5.25rem,12dvh)] items-center justify-center rounded-full ' +
    'text-[2rem] font-medium transition-transform active:scale-95 disabled:opacity-40';
  const key = clsx(shape, 'text-fg', onSurface ? 'bg-surface-2 active:bg-border' : 'bg-surface active:bg-surface-2');
  // No circle on keys that aren't digits.
  const plainKey = clsx(shape, onSurface ? 'active:bg-surface-2' : 'active:bg-surface');

  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-6">
      <div
        className="flex h-6 items-center gap-4"
        role="status"
        aria-label={`${value.length} of ${length} digits entered`}
      >
        {Array.from({ length }, (_, i) => (
          <span
            key={i}
            className={clsx(
              'h-4 w-4 rounded-full border-2 transition-colors',
              i < value.length ? 'border-brand bg-brand' : 'border-subtle',
            )}
          />
        ))}
      </div>
      <p role="alert" className="-mt-3 h-5 text-[14px] text-danger">
        {error ?? ''}
      </p>
      <div className="grid w-full grid-cols-3 justify-items-center gap-x-6 gap-y-4">
        {KEYS.map((digit) => (
          <button key={digit} type="button" className={key} disabled={disabled} onClick={() => press(digit)}>
            {digit}
          </button>
        ))}
        {extraKey ? (
          <button
            type="button"
            aria-label={extraKey.label}
            className={clsx(plainKey, 'text-brand')}
            onClick={extraKey.onPress}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[32px]">
              {extraKey.icon}
            </span>
          </button>
        ) : (
          <span />
        )}
        <button type="button" className={key} disabled={disabled} onClick={() => press('0')}>
          0
        </button>
        <button
          type="button"
          aria-label="Delete digit"
          className={clsx(plainKey, 'text-fg')}
          disabled={disabled || value.length === 0}
          onClick={back}
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[28px]">backspace</span>
        </button>
      </div>
    </div>
  );
}

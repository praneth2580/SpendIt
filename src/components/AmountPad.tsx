import { useState } from 'react';
import clsx from 'clsx';
import { readSplit, toggleSplit, type CalcKey } from '../lib/calc';

type PadKey = { keys: CalcKey[]; label: string; spoken?: string; icon?: string; strong?: boolean };

const one = (key: CalcKey): PadKey => ({ keys: [key], label: key });

const MAIN: PadKey[] = [
  one('7'), one('8'), one('9'),
  { keys: ['back'], label: '', spoken: 'Delete last', icon: 'backspace', strong: true },
  one('4'), one('5'), one('6'),
  { keys: ['+'], label: '+', spoken: 'Add', strong: true },
  one('1'), one('2'), one('3'),
  { keys: ['-'], label: '−', spoken: 'Subtract', strong: true },
  { keys: ['.'], label: '.', spoken: 'Decimal point' },
  one('0'),
  { keys: ['0', '0'], label: '00', spoken: 'Double zero' },
];

const EXTRA: PadKey[] = [
  { keys: ['clear'], label: 'C', spoken: 'Clear' },
  { keys: ['brackets'], label: '( )', spoken: 'Bracket' },
  { keys: ['%'], label: '%', spoken: 'Percent' },
  { keys: ['*'], label: '×', spoken: 'Multiply' },
  { keys: ['/'], label: '÷', spoken: 'Divide' },
];

const SPLITS = [2, 3, 4, 5];

type AmountPadProps = {
  value: string;
  hasAmount: boolean;
  press: (...keys: CalcKey[]) => void;
  /** Replaces the whole expression, used for splitting */
  onReplace: (expression: string) => void;
};

/** Number pad for the add screen. Less common sums open with the last key. */
export default function AmountPad({ value, hasAmount, press, onReplace }: AmountPadProps) {
  const [expanded, setExpanded] = useState(false);
  const split = readSplit(value);

  const keyClass = (strong?: boolean) =>
    clsx(
      'flex h-12 short:h-11 items-center justify-center rounded-xl font-medium select-none touch-manipulation',
      'transition-transform active:scale-95 motion-reduce:transition-none',
      strong ? 'bg-brand-muted text-brand text-[1.375rem]' : 'bg-[var(--input-bg)] text-fg text-[1.375rem]',
    );
  const renderKey = ({ keys, label, spoken, icon, strong }: PadKey) => (
    <button
      key={keys.join('') + label}
      type="button"
      aria-label={spoken ?? label}
      onClick={() => press(...keys)}
      className={keyClass(strong)}
    >
      {icon ? (
        <span aria-hidden="true" className="material-symbols-outlined">{icon}</span>
      ) : (
        label
      )}
    </button>
  );

  return (
    <div role="group" aria-label="Number pad" className="flex flex-col gap-1.5">
      {expanded ? (
        <>
          <div className="flex items-center gap-1.5">
            <span className="mr-auto text-[14px] text-muted">Split between</span>
            {SPLITS.map((people) => (
              <button
                key={people}
                type="button"
                aria-label={`Split between ${people} people`}
                aria-pressed={split?.people === people}
                disabled={!hasAmount}
                onClick={() => onReplace(toggleSplit(value, people))}
                className={clsx(
                  'h-10 w-12 rounded-xl text-[15px] font-semibold disabled:opacity-40',
                  split?.people === people ? 'bg-brand text-brand-fg' : 'bg-brand-muted text-brand',
                )}
              >
                {people}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {EXTRA.map((key) => renderKey({ ...key, strong: true }))}
          </div>
        </>
      ) : null}
      <div className="grid grid-cols-4 gap-1.5">
        {MAIN.map(renderKey)}
        <button
          type="button"
          aria-label="Calculator and split"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
          className={keyClass(true)}
        >
          <span aria-hidden="true" className="material-symbols-outlined">
            {expanded ? 'keyboard_arrow_down' : 'calculate'}
          </span>
        </button>
      </div>
    </div>
  );
}

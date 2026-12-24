import { useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import {
  evaluateAmount,
  formatAmountValue,
  formatExpression,
  isCalculation,
  pressCalcKey,
  readSplit,
  toggleSplit,
  type CalcKey,
} from '../lib/calc';
import Button from './ui/Button';

type KeyDef = { key: CalcKey; label: string; icon?: string; kind: 'digit' | 'operator' | 'tool' };

const digit = (key: CalcKey): KeyDef => ({ key, label: key, kind: 'digit' });

const KEYS: KeyDef[] = [
  { key: 'clear', label: 'Clear', kind: 'tool' },
  { key: 'brackets', label: '( )', kind: 'tool' },
  { key: '%', label: '%', kind: 'tool' },
  { key: '/', label: '÷', kind: 'operator' },
  digit('7'), digit('8'), digit('9'),
  { key: '*', label: '×', kind: 'operator' },
  digit('4'), digit('5'), digit('6'),
  { key: '-', label: '−', kind: 'operator' },
  digit('1'), digit('2'), digit('3'),
  { key: '+', label: '+', kind: 'operator' },
  digit('.'), digit('0'),
  { key: 'back', label: 'Delete last', icon: 'backspace', kind: 'digit' },
  { key: 'equals', label: '=', kind: 'operator' },
];

const SPOKEN: Partial<Record<CalcKey, string>> = {
  brackets: 'Bracket',
  '%': 'Percent',
  '/': 'Divide',
  '*': 'Multiply',
  '-': 'Subtract',
  '+': 'Add',
  '.': 'Decimal point',
  equals: 'Equals',
};

const KEYBOARD: Record<string, CalcKey> = {
  Backspace: 'back',
  Delete: 'clear',
  '=': 'equals',
  ',': '.',
  x: '*',
  '(': 'brackets',
  ')': 'brackets',
};

const SPLITS = [2, 3, 4, 5];

type AmountCalculatorProps = {
  value: string;
  onChange: (expression: string) => void;
  onDone: () => void;
  doneLabel: string;
  currencySymbol: string;
};

export default function AmountCalculator({
  value,
  onChange,
  onDone,
  doneLabel,
  currencySymbol,
}: AmountCalculatorProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  // An amount that was already there is replaced by the next digit, like selected text.
  const [replaceNext, setReplaceNext] = useState(() => value !== '' && !isCalculation(value));

  const result = evaluateAmount(value);
  const canFinish = result.ok && result.value > 0;
  const calculating = isCalculation(value);
  const split = readSplit(value);
  const amountText = !calculating
    ? formatExpression(value) || '0'
    : result.ok
      ? formatAmountValue(result.value)
      : '—';

  const press = useCallback(
    (key: CalcKey) => {
      const startOver = replaceNext && (/^\d$/.test(key) || key === '.');
      onChange(pressCalcKey(startOver ? '' : value, key));
      setReplaceNext(key === 'equals' && canFinish);
    },
    [canFinish, onChange, replaceNext, value],
  );

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea, select')) return;

      if (event.key === 'Enter') {
        // Enter still presses a button reached with Tab.
        if (target !== rootRef.current && target.closest('button, a')) return;
        event.preventDefault();
        if (canFinish) onDone();
        return;
      }

      const key = /^[\d.+\-*/%]$/.test(event.key)
        ? (event.key as CalcKey)
        : KEYBOARD[event.key];
      if (!key) return;
      event.preventDefault();
      rootRef.current?.focus({ preventScroll: true });
      press(key);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [canFinish, onDone, press]);

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="group"
      aria-label="Amount calculator"
      className="outline-none flex flex-col gap-4 short:gap-2.5"
    >
      <div className="px-1 text-right">
        <p className="h-6 text-[15px] text-muted tabular-nums truncate [direction:rtl]">
          <bdi dir="ltr">{calculating ? formatExpression(value) : ''}</bdi>
        </p>
        <p
          aria-live="polite"
          className={clsx(
            'mt-1 short:mt-0 font-bold tabular-nums tracking-tight leading-tight whitespace-nowrap',
            amountText.length > 12 ? 'text-[1.75rem]' : 'text-[2.75rem] short:text-[2.25rem]',
            value ? 'text-fg' : 'text-subtle',
          )}
        >
          <span className="font-medium text-muted text-[0.6em] mr-1.5">{currencySymbol}</span>
          <span className={clsx('rounded-lg', replaceNext && 'bg-brand-muted px-1 -mr-1')}>
            {amountText}
          </span>
        </p>
        <p className="h-5 mt-1 short:mt-0 text-[13px]">
          {!result.ok ? (
            <span className="text-danger">{result.error}</span>
          ) : split ? (
            <span className="text-muted">
              Your share, split between {split.people}
            </span>
          ) : null}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-muted text-[13px] shrink-0 mr-auto">Split between</span>
        {SPLITS.map((people) => {
          const active = split?.people === people;
          return (
            <button
              key={people}
              type="button"
              aria-label={`Split between ${people} people`}
              aria-pressed={active}
              disabled={!canFinish}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onChange(toggleSplit(value, people));
                setReplaceNext(false);
              }}
              className={clsx(
                'h-11 w-11 shrink-0 short:h-9 rounded-full text-[15px] font-semibold tabular-nums transition-colors disabled:opacity-40',
                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand',
                active ? 'bg-brand text-brand-fg' : 'bg-brand-muted text-brand',
              )}
            >
              {people}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-4 gap-2 short:gap-1.5">
        {KEYS.map(({ key, label, icon, kind }) => (
          <button
            key={key}
            type="button"
            aria-label={SPOKEN[key] ?? label}
            // Keep focus on the calculator so Enter finishes instead of repeating this key.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => press(key)}
            className={clsx(
              'h-[3.25rem] short:h-11 rounded-2xl flex items-center justify-center select-none touch-manipulation',
              'transition-transform active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100',
              'focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand',
              kind === 'digit' && 'bg-[var(--input-bg)] text-fg text-[1.375rem] font-medium',
              kind === 'operator' && 'bg-brand-muted text-brand text-[1.625rem] font-medium',
              kind === 'tool' && 'text-muted text-[1.0625rem] font-medium hover:bg-surface-2',
            )}
          >
            {icon ? <span aria-hidden="true" className="material-symbols-outlined">{icon}</span> : label}
          </button>
        ))}
      </div>

      <Button size="lg" fullWidth disabled={!canFinish} onClick={onDone}>
        {doneLabel}
      </Button>
    </div>
  );
}

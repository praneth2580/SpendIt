import { useCallback, useEffect, useRef, useState } from 'react';
import { evaluateAmount, isCalculation, pressCalcKey, type CalcKey } from '../lib/calc';

const KEYBOARD: Record<string, CalcKey> = {
  Backspace: 'back',
  Delete: 'clear',
  '=': 'equals',
  ',': '.',
  x: '*',
  '(': 'brackets',
  ')': 'brackets',
};

type AmountKeysOptions = {
  value: string;
  onChange: (expression: string) => void;
  /** Enter was pressed on a physical keyboard */
  onEnter: () => void;
};

/** Key handling shared by the calculator and the add screen. */
export function useAmountKeys({ value, onChange, onEnter }: AmountKeysOptions) {
  const rootRef = useRef<HTMLDivElement>(null);
  // An amount that was already there is replaced by the next digit, like selected text.
  const [replaceNext, setReplaceNext] = useState(() => value !== '' && !isCalculation(value));

  const result = evaluateAmount(value);
  const hasAmount = result.ok && result.value > 0;

  const press = useCallback(
    (...keys: CalcKey[]) => {
      const startOver = replaceNext && (/^\d$/.test(keys[0]!) || keys[0] === '.');
      onChange(keys.reduce(pressCalcKey, startOver ? '' : value));
      setReplaceNext(keys.at(-1) === 'equals' && hasAmount);
    },
    [hasAmount, onChange, replaceNext, value],
  );

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea, select')) return;
      // Another dialog is open on top of this one.
      const dialog = rootRef.current?.closest('[role="dialog"]');
      const focused = target.closest('[role="dialog"]');
      if (focused && dialog && focused !== dialog) return;

      if (event.key === 'Enter') {
        // Enter still presses a button reached with Tab.
        if (target !== rootRef.current && target.closest('button, a')) return;
        event.preventDefault();
        onEnter();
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
  }, [onEnter, press]);

  return { rootRef, result, hasAmount, press, replaceNext, setReplaceNext };
}

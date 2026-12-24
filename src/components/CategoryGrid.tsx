import { useState } from 'react';
import clsx from 'clsx';
import type { Category } from '../store/types';

const COLLAPSED = 7;

type CategoryGridProps = {
  /** Most used first */
  categories: Category[];
  value: string;
  onChange: (id: string) => void;
  /** Leave out to hide "New category" */
  onCreate?: () => void;
};

/** Large category buttons, four to a row. The chosen one is always visible. */
export default function CategoryGrid({ categories, value, onChange, onCreate }: CategoryGridProps) {
  const [expanded, setExpanded] = useState(false);
  // Without "New category" its place can hold one more.
  const collapsible = categories.length > (onCreate ? COLLAPSED : COLLAPSED + 1);
  let visible = categories;
  if (collapsible && !expanded) {
    visible = categories.slice(0, COLLAPSED);
    const chosen = categories.find((c) => c.id === value);
    if (chosen && !visible.includes(chosen)) visible = [...visible.slice(0, -1), chosen];
  }

  const tile = (key: string, icon: string, label: string, onClick: () => void, state?: boolean) => (
    <button
      key={key}
      type="button"
      aria-pressed={state}
      onClick={onClick}
      className={clsx(
        'flex h-16 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5',
        'font-medium leading-[1.15] touch-manipulation',
        // Keeps long words such as "Entertainment" on one line.
        /\S{12}/.test(label) ? 'text-[12px] tracking-tight' : 'text-[13px]',
        state === undefined
          ? 'text-brand'
          : state
            ? 'bg-brand text-brand-fg'
            : 'bg-[var(--input-bg)] text-fg',
      )}
    >
      <span aria-hidden="true" className="material-symbols-outlined text-[24px]">
        {icon}
      </span>
      <span className="line-clamp-2 max-w-full break-words text-center">{label}</span>
    </button>
  );

  return (
    <div role="group" aria-label="Category" className="grid shrink-0 grid-cols-4 gap-2">
      {visible.map((c) => tile(c.id, c.icon, c.name, () => onChange(c.id), c.id === value))}
      {collapsible && !expanded
        ? tile('more', 'more_horiz', `${categories.length - COLLAPSED} more`, () => setExpanded(true))
        : onCreate
          ? tile('new', 'add', 'New category', onCreate)
          : null}
    </div>
  );
}

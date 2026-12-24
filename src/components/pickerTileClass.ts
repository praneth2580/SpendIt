import clsx from 'clsx';

export function pickerTileClass(active: boolean, className?: string) {
  return clsx(
    'inline-flex h-11 max-w-full items-center gap-2 rounded-xl border px-3.5 text-[15px] font-medium transition-colors',
    active
      ? 'border-brand bg-brand text-brand-fg'
      : 'border-border bg-surface-2 text-fg hover:border-border-strong',
    className,
  );
}

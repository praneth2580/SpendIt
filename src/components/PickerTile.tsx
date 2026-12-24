import { Children, isValidElement, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { pickerTileClass } from './pickerTileClass';

type PickerTileProps = {
  active: boolean;
  onClick: () => void;
  icon: string;
  label: string;
  className?: string;
  'aria-label'?: string;
};

export default function PickerTile({
  active,
  onClick,
  icon,
  label,
  className,
  'aria-label': ariaLabel,
}: PickerTileProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel ?? label}
      aria-pressed={active}
      className={pickerTileClass(active, className)}
    >
      <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
        {icon}
      </span>
      <span className="truncate">{label}</span>
    </button>
  );
}

type PickerRailProps = {
  children: ReactNode;
  className?: string;
  /** Choices shown before "More". The selected one always stays visible. */
  limit?: number;
};

/** Wrapping group of choices, so nothing hides off the side of the screen. */
export function PickerRail({ children, className, limit = 7 }: PickerRailProps) {
  const [expanded, setExpanded] = useState(false);
  const items = Children.toArray(children);
  const collapsible = items.length > limit + 1;
  const visible =
    expanded || !collapsible
      ? items
      : items.filter(
          (item, index) =>
            index < limit || (isValidElement<{ active?: boolean }>(item) && item.props.active),
        );

  return (
    <div className={clsx('flex flex-wrap gap-2', className)}>
      {visible}
      {collapsible ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
          className="h-11 px-3 text-brand text-[15px] font-semibold"
        >
          {expanded ? 'Show less' : `${items.length - visible.length} more`}
        </button>
      ) : null}
    </div>
  );
}

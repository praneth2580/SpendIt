import clsx from 'clsx';

/** Amount used of a limit. Turns red once it is over. */
export default function BudgetBar({ spent, limit }: { spent: number; limit: number }) {
  const percent = limit > 0 ? Math.min(100, (spent / limit) * 100) : 0;
  return (
    <span aria-hidden="true" className="block h-2 rounded-full bg-[var(--input-bg)] overflow-hidden">
      <span
        className={clsx('block h-full rounded-full', spent > limit ? 'bg-danger' : 'bg-brand')}
        style={{ width: `${percent}%` }}
      />
    </span>
  );
}

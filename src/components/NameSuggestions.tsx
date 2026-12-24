import { formatCurrency } from '../lib/format';
import type { Repeat } from '../lib/usage';
import { useAppSelector } from '../store/hooks';

type NameSuggestionsProps = {
  repeats: Repeat[];
  /** An amount was entered already, so picking a name won't change it */
  hasAmount: boolean;
  onPick: (repeat: Repeat) => void;
};

/** Names used before, with the details that come with them. */
export default function NameSuggestions({ repeats, hasAmount, onPick }: NameSuggestionsProps) {
  const { accounts, categories, settings } = useAppSelector((state) => state.app);

  return (
    <ul aria-label="Used before" className="-mt-1 shrink-0">
      {repeats.map((repeat) => {
        const category = categories.find((c) => c.id === repeat.categoryId);
        const past = formatCurrency(repeat.amount, settings.currency);
        const about = [
          category?.name,
          accounts.find((a) => a.id === repeat.accountId)?.name,
          hasAmount ? `${past} before` : undefined,
        ].filter(Boolean);
        return (
          <li key={repeat.merchant}>
            <button
              type="button"
              onClick={() => onPick(repeat)}
              className="flex h-14 w-full items-center gap-3 rounded-xl px-2 text-left active:bg-[var(--input-bg)]"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-muted">
                {category?.icon ?? 'history'}
              </span>
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate text-[16px] font-medium">{repeat.merchant}</span>
                <span className="truncate text-[13px] text-muted">{about.join(', ')}</span>
              </span>
              {hasAmount ? null : (
                <span className="text-[16px] font-medium tabular-nums">{past}</span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

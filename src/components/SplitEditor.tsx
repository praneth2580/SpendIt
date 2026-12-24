import type { SplitDraft } from '../lib/splits';
import { cleanAmount, formatCurrency } from '../lib/format';
import { useAppSelector } from '../store/hooks';
import Button from './ui/Button';

type SplitEditorProps = {
  drafts: SplitDraft[];
  onChange: (drafts: SplitDraft[]) => void;
  mainCategoryId: string;
  /** What the main category keeps */
  rest: number;
  error?: string;
};

/** Puts parts of one payment in other categories. */
export default function SplitEditor({
  drafts,
  onChange,
  mainCategoryId,
  rest,
  error,
}: SplitEditorProps) {
  const { categories, settings } = useAppSelector((state) => state.app);
  const main = categories.find((c) => c.id === mainCategoryId);
  const used = new Set([mainCategoryId, ...drafts.map((d) => d.categoryId)]);
  const update = (index: number, change: Partial<SplitDraft>) =>
    onChange(drafts.map((draft, i) => (i === index ? { ...draft, ...change } : draft)));

  if (!main) {
    return <p className="text-muted text-[14px]">Choose the main category first.</p>;
  }

  return (
    <div role="group" aria-label="Split categories" className="flex flex-col gap-2">
      <p className="section-label">Split categories</p>
      {drafts.map((draft, index) => {
        const name = categories.find((c) => c.id === draft.categoryId)?.name ?? 'part';
        return (
          <div key={index} className="flex items-center gap-2">
            <select
              aria-label="Category of this part"
              value={draft.categoryId}
              onChange={(event) => update(index, { categoryId: event.target.value })}
              className="input-field min-w-0 flex-1"
            >
              <option value="">Category</option>
              {categories
                .filter((c) => c.id === draft.categoryId || !used.has(c.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
            <input
              type="text"
              inputMode="decimal"
              aria-label={`Amount for ${name}`}
              placeholder="0"
              value={draft.amount}
              onChange={(event) => update(index, { amount: cleanAmount(event.target.value) })}
              className="input-field !w-28 text-right tabular-nums"
            />
            <button
              type="button"
              aria-label={`Remove ${name}`}
              onClick={() => onChange(drafts.filter((_, i) => i !== index))}
              className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
                close
              </span>
            </button>
          </div>
        );
      })}
      {drafts.length > 0 ? (
        error ? (
          <p className="text-danger text-[14px]">{error}</p>
        ) : (
          <p className="text-muted text-[14px] tabular-nums">
            {main.name} keeps {formatCurrency(rest, settings.currency)}
          </p>
        )
      ) : null}
      {used.size - (used.has('') ? 1 : 0) < categories.length ? (
        <Button
          variant="secondary"
          fullWidth
          onClick={() => onChange([...drafts, { categoryId: '', amount: '' }])}
        >
          {drafts.length > 0 ? 'Add another category' : 'Add a category'}
        </Button>
      ) : null}
    </div>
  );
}

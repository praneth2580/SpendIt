import { useId, useMemo, useState } from 'react';
import clsx from 'clsx';
import { addTags, normalizeTag, summarizeTags } from '../lib/tags';
import { useAppSelector } from '../store/hooks';

type TagInputProps = {
  value: string[];
  onChange: (tags: string[]) => void;
  /** Background of the field, to stand out from what it sits on */
  fieldClassName?: string;
};

const SUGGESTED = 6;

/** Tags as chips. Space, comma or Enter adds what was typed; tags used before are suggested. */
export default function TagInput({
  value,
  onChange,
  fieldClassName = 'bg-[var(--input-bg)]',
}: TagInputProps) {
  const id = useId();
  const transactions = useAppSelector((state) => state.app.transactions);
  const [text, setText] = useState('');
  const known = useMemo(() => summarizeTags(transactions).map((s) => s.tag), [transactions]);
  const typed = normalizeTag(text);
  const suggestions = known
    .filter((tag) => !value.includes(tag) && (!typed || tag.startsWith(typed)))
    .slice(0, SUGGESTED);

  const add = (raw: string) => {
    const next = addTags(value, raw);
    if (next.length !== value.length) onChange(next);
    setText('');
  };

  return (
    <div>
      <label htmlFor={id} className="section-label mb-2 block">
        Tags
      </label>
      <div className={clsx('flex flex-wrap items-center gap-2 rounded-xl px-2 py-2', fieldClassName)}>
        {value.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => onChange(value.filter((t) => t !== tag))}
            aria-label={`Remove #${tag}`}
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-brand-muted pl-3 pr-2 text-[15px] font-medium text-brand"
          >
            #{tag}
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">close</span>
          </button>
        ))}
        <input
          id={id}
          type="text"
          value={text}
          onChange={(event) => {
            const next = event.target.value;
            // A space or comma ends a tag.
            if (/[\s,]$/.test(next)) add(next);
            else setText(next);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && typed) {
              event.preventDefault();
              add(text);
            } else if (event.key === 'Backspace' && !text && value.length > 0) {
              onChange(value.slice(0, -1));
            }
          }}
          onBlur={() => {
            if (typed) add(text);
          }}
          enterKeyHint="done"
          autoComplete="off"
          placeholder={value.length === 0 ? 'e.g. goa-trip' : 'Add a tag'}
          className="h-9 min-w-[8rem] flex-1 bg-transparent px-1 text-[16px] text-fg outline-none placeholder:text-subtle"
        />
      </div>
      {suggestions.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Tags used before">
          {suggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              // Keeps the field from losing focus and adding half a tag first.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => add(tag)}
              className="h-9 rounded-lg border border-border px-3 text-[15px] text-muted"
            >
              #{tag}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

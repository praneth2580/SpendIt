import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

type PageHeaderProps = {
  title: string;
  /** Parent page. Main tabs leave this out and show the settings button instead. */
  back?: { to: string; label: string };
  actions?: ReactNode;
};

const iconButton =
  'h-11 w-11 shrink-0 rounded-full flex items-center justify-center text-fg hover:bg-surface transition-colors';

export default function PageHeader({ title, back, actions }: PageHeaderProps) {
  return (
    <header className="sticky top-0 z-40 -mb-4 -mx-4 px-4 bg-app pt-[var(--safe-top)] md:static md:mx-0 md:px-0 md:pt-0">
        <div className="flex min-h-[3.75rem] items-center gap-2">
          {back ? (
            <Link to={back.to} aria-label={back.label} className={`${iconButton} -ml-2.5`}>
              <span aria-hidden="true" className="material-symbols-outlined">arrow_back</span>
            </Link>
          ) : null}
          <h1 className="page-title min-w-0 flex-1 truncate">{title}</h1>
          {actions}
          {back ? null : (
            <Link to="/settings" aria-label="Settings" className={`${iconButton} -mr-2.5 md:hidden`}>
              <span aria-hidden="true" className="material-symbols-outlined">settings</span>
            </Link>
          )}
        </div>
      </header>
  );
}

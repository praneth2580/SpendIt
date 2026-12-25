import { NavLink } from 'react-router-dom';
import clsx from 'clsx';
import Logo from './Logo';

const navItems = [
  { to: '/', label: 'Home' },
  { to: '/transactions', label: 'Activity' },
  { to: '/people', label: 'People' },
  { to: '/stats', label: 'Insights' },
  { to: '/settings', label: 'Settings' },
];

/** Wide screens only. Phones use the page header and bottom bar. */
export default function TopAppBar() {
  return (
    <header className="hidden md:block fixed top-0 z-50 w-full border-b border-border bg-surface">
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-6 px-8">
        <NavLink to="/" aria-label="SpendIt home">
          <Logo size="sm" />
        </NavLink>
        <nav className="flex flex-1 items-center gap-1" aria-label="Main navigation">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                clsx(
                  'rounded-xl px-3.5 py-2 text-[15px] transition-colors',
                  isActive
                    ? 'bg-brand-muted text-brand font-semibold'
                    : 'text-muted font-medium hover:text-fg',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <NavLink
          to="/add"
          className="flex h-10 items-center gap-1.5 rounded-xl bg-brand px-4 text-[15px] font-semibold text-brand-fg"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[20px]">add</span>
          Add transaction
        </NavLink>
      </div>
    </header>
  );
}

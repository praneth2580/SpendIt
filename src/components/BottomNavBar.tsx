import { NavLink, useLocation } from 'react-router-dom';
import clsx from 'clsx';

const items = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/transactions', label: 'Activity', icon: 'receipt_long' },
  { to: '/add', label: 'Add', icon: 'add', fab: true },
  { to: '/people', label: 'People', icon: 'group' },
  { to: '/stats', label: 'Insights', icon: 'bar_chart' },
];

export default function BottomNavBar() {
  const { pathname } = useLocation();
  // The edit screen has its own save bar here.
  if (/^\/transactions\/./.test(pathname)) return null;

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-50 md:hidden bg-surface border-t border-border pb-[env(safe-area-inset-bottom)]"
      aria-label="Main navigation"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center">
        {items.map((item) =>
          item.fab ? (
            <NavLink
              key={item.to}
              to={item.to}
              aria-label="Add transaction"
              className="mx-auto flex h-12 w-14 items-center justify-center rounded-2xl bg-brand text-brand-fg transition-transform active:scale-95 motion-reduce:transition-none"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[28px]">{item.icon}</span>
            </NavLink>
          ) : (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                clsx(
                  'flex h-full flex-col items-center justify-center gap-0.5 text-[12px]',
                  isActive ? 'text-brand font-semibold' : 'text-muted font-medium',
                )
              }
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[24px]">{item.icon}</span>
              {item.label}
            </NavLink>
          ),
        )}
      </div>
    </nav>
  );
}

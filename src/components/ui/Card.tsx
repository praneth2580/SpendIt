import clsx from 'clsx';
import type { ReactNode } from 'react';

type CardProps = {
  children: ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
};

const paddingMap = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-6',
};

export default function Card({ children, className, padding = 'md' }: CardProps) {
  return (
    <section className={clsx('rounded-2xl bg-surface', paddingMap[padding], className)}>
      {children}
    </section>
  );
}

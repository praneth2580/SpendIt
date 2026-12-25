import clsx from 'clsx';

type Column = {
  label: string;
  /** Read aloud and shown on hover */
  title: string;
  parts: { value: number; color: string }[];
  highlight?: boolean;
};

/**
 * Columns of stacked bars, drawn with boxes so labels stay sharp at any width.
 * A single part per column makes a plain bar chart.
 */
export function StackedColumns({ columns, height = 'h-40' }: { columns: Column[]; height?: string }) {
  const tallest = Math.max(1, ...columns.map((c) => c.parts.reduce((sum, p) => sum + Math.max(0, p.value), 0)));
  return (
    <div className="flex gap-1.5" role="list">
      {columns.map((column, i) => {
        const total = column.parts.reduce((sum, p) => sum + Math.max(0, p.value), 0);
        return (
          <div key={i} role="listitem" aria-label={column.title} title={column.title} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            <div className={clsx('flex w-full items-end justify-center border-b border-border-strong', height)}>
              <div
                className={clsx('flex w-full max-w-[1.75rem] flex-col-reverse overflow-hidden rounded-t', !column.highlight && 'opacity-80')}
                style={{ height: `${(total / tallest) * 100}%` }}
              >
                {column.parts.map((part, j) =>
                  part.value > 0 ? (
                    <div key={j} style={{ height: `${(part.value / total) * 100}%`, background: part.color }} />
                  ) : null,
                )}
              </div>
            </div>
            <span className={clsx('max-w-full truncate text-[12px]', column.highlight ? 'font-semibold text-fg' : 'text-muted')}>
              {column.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Two bars per column, side by side, e.g. money in and money out. */
export function PairedColumns({
  columns,
  colors,
}: {
  columns: { label: string; title: string; values: [number, number] }[];
  colors: [string, string];
}) {
  const tallest = Math.max(1, ...columns.flatMap((c) => c.values));
  return (
    <div className="flex gap-1.5" role="list">
      {columns.map((column, i) => (
        <div key={i} role="listitem" aria-label={column.title} title={column.title} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
          <div className="flex h-40 w-full items-end justify-center gap-0.5 border-b border-border-strong">
            {column.values.map((value, j) => (
              <div
                key={j}
                className="w-full max-w-[0.8rem] rounded-t"
                style={{ height: `${(Math.max(0, value) / tallest) * 100}%`, background: colors[j] }}
              />
            ))}
          </div>
          <span className="max-w-full truncate text-[12px] text-muted">{column.label}</span>
        </div>
      ))}
    </div>
  );
}

/** A line over time. Labels are boxes under the drawing, so they don't stretch with it. */
export function LineChart({
  values,
  labels,
  title,
  color = 'var(--brand)',
}: {
  values: number[];
  labels: string[];
  title: string;
  color?: string;
}) {
  // Fitted to the values rather than starting at zero, so a change shows as one.
  const low = Math.min(...values);
  const high = Math.max(...values);
  const pad = (high - low) * 0.15 || Math.abs(high) * 0.1 || 1;
  const min = low >= 0 ? Math.max(0, low - pad) : low - pad;
  const max = high + pad;
  const span = max - min;
  const width = 100;
  const height = 40;
  const x = (i: number) => (values.length === 1 ? width / 2 : (i / (values.length - 1)) * width);
  const y = (v: number) => height - ((v - min) / span) * height;
  const line = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const area = `0,${height} ${line} ${width},${height}`;
  return (
    <figure>
      <svg
        viewBox={`0 -2 ${width} ${height + 4}`}
        preserveAspectRatio="none"
        className="h-40 w-full overflow-visible"
        role="img"
        aria-label={title}
      >
        {min < 0 ? (
          <line x1="0" x2={width} y1={y(0)} y2={y(0)} stroke="var(--border-strong)" vectorEffect="non-scaling-stroke" strokeDasharray="4 4" />
        ) : null}
        <polygon points={area} fill={color} opacity="0.12" />
        <polyline points={line} fill="none" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <div className="mt-1.5 flex">
        {labels.map((label, i) => (
          <span key={i} className="min-w-0 flex-1 truncate text-center text-[12px] text-muted">
            {label}
          </span>
        ))}
      </div>
    </figure>
  );
}

/** A ring of parts, with something in the middle. Parts under 1% still get a sliver. */
export function Donut({
  parts,
  size = 160,
  thickness = 18,
  label,
  children,
}: {
  parts: { value: number; color: string }[];
  size?: number;
  thickness?: number;
  /** Read aloud instead of the drawing */
  label: string;
  children?: React.ReactNode;
}) {
  const total = parts.reduce((sum, p) => sum + Math.max(0, p.value), 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const gap = parts.length > 1 ? 2 : 0;
  let offset = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--bg-surface-2)" strokeWidth={thickness} />
        {total > 0
          ? parts.map((part, i) => {
              const length = Math.max(1.5, (Math.max(0, part.value) / total) * circumference - gap);
              const dash = `${length} ${circumference - length}`;
              const circle = (
                <circle
                  key={i}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={part.color}
                  strokeWidth={thickness}
                  strokeDasharray={dash}
                  strokeDashoffset={-offset}
                />
              );
              offset += (Math.max(0, part.value) / total) * circumference;
              return circle;
            })
          : null}
      </svg>
      {children ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
      ) : null}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-muted">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: item.color }} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/** "+12%" against an earlier amount, red when spending went up. */
export function Change({ now, before, goodWhenDown = true }: { now: number; before: number; goodWhenDown?: boolean }) {
  if (before <= 0) return now > 0 ? <span className="text-muted">new</span> : null;
  const change = (now - before) / before;
  if (Math.abs(change) < 0.005) return <span className="text-muted">same</span>;
  const up = change > 0;
  return (
    <span className={clsx('tabular-nums', up === goodWhenDown ? 'text-danger' : 'text-success')}>
      {up ? '+' : '−'}
      {Math.round(Math.abs(change) * 100)}%
    </span>
  );
}

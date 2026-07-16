/** Parse common finance-app date strings into ISO UTC. Returns '' if invalid. */
export function parseImportDate(raw: string): string {
  const value = raw.trim();
  if (!value) return '';

  // Ivy: 2023-08-13T23:55:00 or with millis
  const ivyIso = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?$/.exec(value);
  if (ivyIso) {
    const [, y, mo, d, h, mi, s, frac] = ivyIso;
    const ms = frac ? Number.parseInt(frac.padEnd(3, '0').slice(0, 3), 10) : 0;
    const dt = new Date(
      Number(y),
      Number(mo) - 1,
      Number(d),
      Number(h),
      Number(mi),
      Number(s),
      ms,
    );
    return Number.isNaN(dt.getTime()) ? '' : dt.toISOString();
  }

  // Cashew-ish: 2023-08-13 23:55:00.000000 or without millis
  const cashew = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?$/.exec(value);
  if (cashew) {
    const [, y, mo, d, h, mi, s, frac] = cashew;
    const ms = frac ? Number.parseInt(frac.padEnd(3, '0').slice(0, 3), 10) : 0;
    const dt = new Date(
      Number(y),
      Number(mo) - 1,
      Number(d),
      Number(h),
      Number(mi),
      Number(s),
      ms,
    );
    return Number.isNaN(dt.getTime()) ? '' : dt.toISOString();
  }

  // dd/MM/yyyy[ HH:mm[:ss]]
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(value);
  if (dmy) {
    const [, d, mo, y, h = '0', mi = '0', s = '0'] = dmy;
    const dt = new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));
    return Number.isNaN(dt.getTime()) ? '' : dt.toISOString();
  }

  // yyyy-MM-dd
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (ymd) {
    const [, y, mo, d] = ymd;
    const dt = new Date(Number(y), Number(mo) - 1, Number(d));
    return Number.isNaN(dt.getTime()) ? '' : dt.toISOString();
  }

  const fallback = new Date(value);
  if (Number.isNaN(fallback.getTime())) return '';
  return fallback.toISOString();
}

export function parseAmountNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, '').replace(/\s/g, '');
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function defaultIconForType(type: 'expense' | 'income' | 'transfer') {
  if (type === 'transfer') return 'swap_horiz';
  if (type === 'income') return 'arrow_downward';
  return 'payments';
}

export function defaultIconColorForType(type: 'expense' | 'income' | 'transfer') {
  if (type === 'transfer') return 'primary' as const;
  if (type === 'income') return 'secondary' as const;
  return 'white' as const;
}

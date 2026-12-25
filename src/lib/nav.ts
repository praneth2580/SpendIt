import { CapacitorHttp } from '@capacitor/core';
import type { Investment } from '../store/types';
import { isAndroid } from './capacitor';
import { loadNavCache, saveNavCache } from './db';

/** AMFI publishes every Indian mutual fund's NAV here each business day. */
const NAV_URL = 'https://portal.amfiindia.com/spages/NAVAll.txt';
/** NAVs change once a day, published in the evening. */
const FRESH_HOURS = 6;
const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

export type Scheme = { code: string; name: string; nav: number; date: string };

/** Code, name, NAV and date, kept as arrays to keep the cache small */
type CachedNav = { fetchedAt: number; schemes: [string, string, number, string][] };

/** "24-Dec-2026" → "2026-12-24" */
function amfiDay(text: string): string | undefined {
  const match = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(text.trim());
  const month = match && MONTHS[match[2]!.toLowerCase()];
  return match && month ? `${match[3]}-${month}-${match[1]!.padStart(2, '0')}` : undefined;
}

/**
 * Reads AMFI's NAVAll.txt. Fund lines are "code;ISIN;ISIN;name;plan;option;NAV;date"; older files
 * had no plan and option columns. Headings and blank lines are skipped.
 */
export function parseNavFile(text: string): Scheme[] {
  const schemes: Scheme[] = [];
  for (const line of text.split(/\r?\n/)) {
    const parts = line.split(';');
    if (parts.length < 6 || !/^\d+$/.test(parts[0]!.trim())) continue;
    const nav = Number.parseFloat(parts[parts.length - 2]!);
    const date = amfiDay(parts[parts.length - 1]!);
    if (!Number.isFinite(nav) || nav <= 0 || !date) continue;
    const nameParts = parts.length >= 8 ? [parts[3], parts[4], parts[5]] : [parts[3]];
    const name = nameParts
      .map((p) => p?.trim())
      .filter((p) => p && p !== '-')
      .join(' - ');
    schemes.push({ code: parts[0]!.trim(), name, nav, date });
  }
  return schemes;
}

let memory: CachedNav | undefined;

async function cached(): Promise<CachedNav | undefined> {
  memory ??= (await loadNavCache()) as CachedNav | undefined;
  return memory;
}

/** Live NAVs need the Android app: AMFI's site doesn't let web pages read the file. */
export function canFetchNav(): boolean {
  return isAndroid;
}

async function download(): Promise<CachedNav> {
  const response = await CapacitorHttp.get({ url: NAV_URL, responseType: 'text' });
  if (response.status !== 200 || typeof response.data !== 'string') {
    throw new Error('Couldn’t get today’s NAVs from AMFI. Check the connection.');
  }
  const schemes = parseNavFile(response.data);
  if (schemes.length === 0) throw new Error('AMFI’s NAV file looked empty. Try again later.');
  const next: CachedNav = {
    fetchedAt: Date.now(),
    schemes: schemes.map((s) => [s.code, s.name, s.nav, s.date]),
  };
  memory = next;
  await saveNavCache(next);
  return next;
}

/** Today's list, downloading it when the saved one is old. Falls back to the saved one offline. */
export async function getSchemes(force = false): Promise<{ schemes: Scheme[]; fetchedAt?: number }> {
  let nav = await cached();
  const stale = !nav || Date.now() - nav.fetchedAt > FRESH_HOURS * 3_600_000;
  if (canFetchNav() && (force || stale)) {
    try {
      nav = await download();
    } catch (error) {
      if (!nav) throw error;
    }
  }
  if (!nav) throw new Error('Fund search needs the Android app, which downloads NAVs from AMFI.');
  return {
    schemes: nav.schemes.map(([code, name, value, date]) => ({ code, name, nav: value, date })),
    fetchedAt: nav.fetchedAt,
  };
}

/** Funds whose name has every word typed, shortest names first. */
export function searchSchemes(schemes: Scheme[], query: string, limit = 30): Scheme[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return schemes
    .filter((s) => {
      const name = s.name.toLowerCase();
      return words.every((w) => name.includes(w));
    })
    .sort((a, b) => a.name.length - b.name.length)
    .slice(0, limit);
}

/** Funds whose NAV in the list is newer than the one saved with them. */
export function withLatestNav(investments: Investment[], schemes: Scheme[]): Investment[] {
  const byCode = new Map(schemes.map((s) => [s.code, s]));
  const changed: Investment[] = [];
  for (const investment of investments) {
    const scheme = investment.schemeCode ? byCode.get(investment.schemeCode) : undefined;
    if (!scheme || (investment.price === scheme.nav && investment.priceDate === scheme.date)) continue;
    changed.push({ ...investment, price: scheme.nav, priceDate: scheme.date });
  }
  return changed;
}

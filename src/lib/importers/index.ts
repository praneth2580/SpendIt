import { parseCsv } from '../csv';
import { cashewAdapter } from './cashew';
import { ivyAdapter } from './ivy';
import { spendtAdapter } from './spendt';
import type {
  AdapterParseResult,
  DetectedImportSource,
  ImportAdapter,
  ImportSourceId,
} from './types';

export const IMPORT_ADAPTERS: ImportAdapter[] = [spendtAdapter, ivyAdapter, cashewAdapter];

export const IMPORT_SOURCE_OPTIONS: Array<{ id: ImportSourceId; label: string }> = [
  { id: 'auto', label: 'Auto-detect' },
  { id: 'spendt', label: spendtAdapter.label },
  { id: 'ivy', label: ivyAdapter.label },
  { id: 'cashew', label: cashewAdapter.label },
];

export function getAdapter(id: Exclude<ImportSourceId, 'auto'>): ImportAdapter {
  const found = IMPORT_ADAPTERS.find((a) => a.id === id);
  if (!found) throw new Error(`Unknown import source: ${id}`);
  return found;
}

export function detectImportSource(csvText: string): DetectedImportSource {
  const { headers } = parseCsv(csvText);
  const normalized = headers.map((h) => h.trim().toLowerCase());

  if (ivyAdapter.matchesHeaders(normalized)) {
    return { id: 'ivy', label: ivyAdapter.label, confidence: 'high' };
  }
  if (spendtAdapter.matchesHeaders(normalized)) {
    return { id: 'spendt', label: spendtAdapter.label, confidence: 'high' };
  }
  if (cashewAdapter.matchesHeaders(normalized)) {
    return { id: 'cashew', label: cashewAdapter.label, confidence: 'medium' };
  }

  // Soft fallbacks
  if (normalized.includes('type') && normalized.includes('title') && normalized.includes('amount')) {
    return { id: 'ivy', label: ivyAdapter.label, confidence: 'low' };
  }
  if (normalized.includes('merchant') || normalized.includes('createdat')) {
    return { id: 'spendt', label: spendtAdapter.label, confidence: 'low' };
  }

  return { id: 'spendt', label: spendtAdapter.label, confidence: 'low' };
}

export function parseImportCsv(
  csvText: string,
  source: ImportSourceId,
): AdapterParseResult & { detected: DetectedImportSource } {
  const detected = source === 'auto' ? detectImportSource(csvText) : {
    id: source,
    label: getAdapter(source).label,
    confidence: 'high' as const,
  };
  const adapter = getAdapter(detected.id);
  const parsed = adapter.parse(csvText);
  return { ...parsed, detected };
}

export { readCsvFileAsText } from './encoding';
export type { ImportSourceId, NormalizedImportTx, DetectedImportSource } from './types';

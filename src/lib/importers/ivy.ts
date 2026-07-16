import { parseCsv, type CsvRow } from '../csv';
import {
  defaultIconColorForType,
  defaultIconForType,
  parseAmountNumber,
  parseImportDate,
} from './parseDate';
import type { ImportAdapter, NormalizedImportTx } from './types';

function has(headers: string[], ...names: string[]) {
  return names.every((n) => headers.includes(n));
}

function rowGet(row: CsvRow, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v != null && v.trim()) return v.trim();
  }
  return '';
}

function parseIvyType(raw: string): 'expense' | 'income' | 'transfer' | null {
  const t = raw.trim().toUpperCase();
  if (t === 'EXPENSE' || t === 'EXPENSETRANSACTION') return 'expense';
  if (t === 'INCOME' || t === 'INCOMETRANSACTION') return 'income';
  if (t === 'TRANSFER' || t === 'TRANSFERTRANSACTION') return 'transfer';
  return null;
}

export const ivyAdapter: ImportAdapter = {
  id: 'ivy',
  label: 'Ivy Wallet',
  hint: 'Settings → Export to CSV in Ivy Wallet.',
  matchesHeaders(headers) {
    // Classic Ivy export: Date, Title, Category, Account, Amount, Type, …
    return (
      has(headers, 'date', 'title', 'account', 'amount', 'type') &&
      (headers.includes('transferamount') || headers.includes('toaccount') || headers.includes('description'))
    );
  },
  parse(csvText) {
    const { rows } = parseCsv(csvText);
    const out: NormalizedImportTx[] = [];
    let skippedInvalid = 0;
    const warnings: string[] = [];

    for (const row of rows) {
      const type = parseIvyType(rowGet(row, 'type'));
      if (!type) {
        skippedInvalid += 1;
        continue;
      }

      const createdAt = parseImportDate(rowGet(row, 'date'));
      if (!createdAt) {
        skippedInvalid += 1;
        continue;
      }

      const title = rowGet(row, 'title');
      const description = rowGet(row, 'description');
      const merchant = title || description || (type === 'transfer' ? 'Transfer' : '');
      if (!merchant) {
        skippedInvalid += 1;
        continue;
      }

      const categoryName = rowGet(row, 'category') || undefined;
      const accountName = rowGet(row, 'account') || undefined;
      const toAccountName = rowGet(row, 'toaccount') || undefined;

      const idRaw = rowGet(row, 'id');
      const id = idRaw ? `ivy:${idRaw}` : crypto.randomUUID();

      if (type === 'transfer') {
        const transferAmt =
          parseAmountNumber(rowGet(row, 'transferamount')) ??
          parseAmountNumber(rowGet(row, 'amount')) ??
          parseAmountNumber(rowGet(row, 'receiveamount'));
        if (transferAmt == null || transferAmt === 0) {
          skippedInvalid += 1;
          continue;
        }
        if (!accountName || !toAccountName || accountName.toLowerCase() === toAccountName.toLowerCase()) {
          skippedInvalid += 1;
          continue;
        }

        out.push({
          id,
          createdAt,
          type: 'transfer',
          amount: Math.abs(transferAmt),
          merchant: title || `Transfer to ${toAccountName}`,
          icon: defaultIconForType('transfer'),
          iconColor: defaultIconColorForType('transfer'),
          fromAccountName: accountName,
          toAccountName,
        });
        continue;
      }

      const amountRaw = parseAmountNumber(rowGet(row, 'amount'));
      if (amountRaw == null || amountRaw === 0) {
        skippedInvalid += 1;
        continue;
      }
      if (!accountName) {
        skippedInvalid += 1;
        continue;
      }
      if (type === 'expense' && !categoryName && warnings.length === 0) {
        warnings.push('Some Ivy expenses had no category; using Uncategorized.');
      }

      const amount = type === 'expense' ? -Math.abs(amountRaw) : Math.abs(amountRaw);

      out.push({
        id,
        createdAt,
        type,
        amount,
        merchant,
        icon: defaultIconForType(type),
        iconColor: defaultIconColorForType(type),
        categoryName: type === 'expense' ? categoryName || 'Uncategorized' : undefined,
        accountName,
      });
    }

    return { rows: out, skippedInvalid, warnings };
  },
};

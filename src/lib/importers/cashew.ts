import { parseCsv, type CsvRow } from '../csv';
import {
  defaultIconColorForType,
  defaultIconForType,
  parseAmountNumber,
  parseImportDate,
} from './parseDate';
import type { ImportAdapter, NormalizedImportTx } from './types';

function rowGet(row: CsvRow, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v != null && v.trim()) return v.trim();
  }
  return '';
}

/**
 * Cashew template / export style used by community converters:
 * Date, Amount, Category, Title, Note, Account
 * Amount sign: negative = expense, positive = income.
 * Transfers are often exported as two signed rows under a Transfer category.
 */
export const cashewAdapter: ImportAdapter = {
  id: 'cashew',
  label: 'Cashew',
  hint: 'Use Cashew CSV template columns: Date, Amount, Category, Title, Note, Account.',
  matchesHeaders(headers) {
    const hasDate = headers.includes('date');
    const hasAmount = headers.includes('amount');
    const hasAccount = headers.includes('account');
    const hasTitle = headers.includes('title') || headers.includes('name');
    const hasCategory = headers.includes('category');
    const looksSpendt = headers.includes('createdat') && headers.includes('type') && headers.includes('merchant');
    const looksIvy = headers.includes('type') && (headers.includes('transferamount') || headers.includes('toaccount'));
    return hasDate && hasAmount && hasAccount && hasTitle && hasCategory && !looksSpendt && !looksIvy;
  },
  parse(csvText) {
    const { rows } = parseCsv(csvText);
    const out: NormalizedImportTx[] = [];
    let skippedInvalid = 0;
    const warnings: string[] = [];

    for (const row of rows) {
      const createdAt = parseImportDate(rowGet(row, 'date'));
      if (!createdAt) {
        skippedInvalid += 1;
        continue;
      }

      const amountRaw = parseAmountNumber(rowGet(row, 'amount'));
      if (amountRaw == null || amountRaw === 0) {
        skippedInvalid += 1;
        continue;
      }

      const title = rowGet(row, 'title', 'name');
      const note = rowGet(row, 'note', 'notes', 'description');
      const merchant = title || note;
      if (!merchant) {
        skippedInvalid += 1;
        continue;
      }

      const accountName = rowGet(row, 'account');
      if (!accountName) {
        skippedInvalid += 1;
        continue;
      }

      const categoryName = rowGet(row, 'category');
      const typeHint = rowGet(row, 'type').toLowerCase();
      const isTransferCategory = categoryName.trim().toLowerCase() === 'transfer';

      let type: 'expense' | 'income' | 'transfer' =
        typeHint === 'income' || typeHint === 'expense' || typeHint === 'transfer'
          ? (typeHint as 'expense' | 'income' | 'transfer')
          : amountRaw < 0
            ? 'expense'
            : 'income';

      // Cashew often represents transfers as signed expense/income pairs.
      if (isTransferCategory && type !== 'transfer') {
        type = amountRaw < 0 ? 'expense' : 'income';
        if (warnings.length < 1) {
          warnings.push('Cashew transfer rows import as expense/income pairs (Cashew export style).');
        }
      }

      if (type === 'transfer') {
        const fromAccount = rowGet(row, 'fromaccount', 'account');
        const toAccount = rowGet(row, 'toaccount');
        if (!fromAccount || !toAccount) {
          skippedInvalid += 1;
          continue;
        }
        out.push({
          id: crypto.randomUUID(),
          createdAt,
          type: 'transfer',
          amount: Math.abs(amountRaw),
          merchant,
          icon: defaultIconForType('transfer'),
          iconColor: defaultIconColorForType('transfer'),
          fromAccountName: fromAccount,
          toAccountName: toAccount,
        });
        continue;
      }

      out.push({
        id: crypto.randomUUID(),
        createdAt,
        type,
        amount: type === 'expense' ? -Math.abs(amountRaw) : Math.abs(amountRaw),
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

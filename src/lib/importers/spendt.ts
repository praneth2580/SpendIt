import { parseCsv, parseNamedAmounts, parseRefundLinks, type CsvRow } from '../csv';
import { parsePaymentMethod, parseRefundKind } from '../payment';
import type { TransactionType } from '../../store/types';
import { addTags } from '../tags';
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

export const spendtAdapter: ImportAdapter = {
  id: 'spendt',
  label: 'SpendIt CSV',
  hint: 'CSV exported from SpendIt’s CSV tools.',
  matchesHeaders(headers) {
    return (
      headers.includes('amount') &&
      headers.includes('type') &&
      (headers.includes('createdat') || headers.includes('merchant'))
    );
  },
  parse(csvText) {
    const { rows } = parseCsv(csvText);
    const out: NormalizedImportTx[] = [];
    let skippedInvalid = 0;
    const warnings: string[] = [];

    for (const row of rows) {
      const createdAt = parseImportDate(rowGet(row, 'createdat', 'date', 'timestamp'));
      if (!createdAt) {
        skippedInvalid += 1;
        continue;
      }

      const typeRaw = rowGet(row, 'type').toLowerCase();
      const type: TransactionType =
        typeRaw === 'income' || typeRaw === 'transfer' ? typeRaw : 'expense';

      const amountRaw = parseAmountNumber(rowGet(row, 'amount'));
      if (amountRaw == null || amountRaw === 0) {
        skippedInvalid += 1;
        continue;
      }

      const merchant = rowGet(row, 'merchant', 'note', 'description');
      if (!merchant) {
        skippedInvalid += 1;
        continue;
      }

      const icon = rowGet(row, 'icon') || defaultIconForType(type);
      const iconColorRaw = rowGet(row, 'iconcolor');
      const iconColor =
        iconColorRaw === 'primary' || iconColorRaw === 'secondary' || iconColorRaw === 'tertiary'
          ? iconColorRaw
          : defaultIconColorForType(type);

      const categoryName = rowGet(row, 'category') || undefined;
      const accountName = rowGet(row, 'account') || undefined;
      const fromAccountName = rowGet(row, 'fromaccount') || undefined;
      const toAccountName = rowGet(row, 'toaccount') || undefined;
      const id = rowGet(row, 'id') || crypto.randomUUID();
      const recurringRuleId = rowGet(row, 'recurringruleid') || undefined;

      const offsetId = rowGet(row, 'offsetid') || undefined;
      // A note column only counts as one when there is also a name column.
      const note = rowGet(row, 'merchant') ? rowGet(row, 'note') || undefined : undefined;
      const tags = addTags([], ...rowGet(row, 'tags').split(/[\s,;]+/));
      const extras = { note, tags: tags.length > 0 ? tags : undefined };
      const paidByName = type === 'expense' ? rowGet(row, 'paidby') || undefined : undefined;

      if (type === 'transfer') {
        if (fromAccountName && fromAccountName.toLowerCase() === toAccountName?.toLowerCase()) {
          skippedInvalid += 1;
          continue;
        }
        out.push({
          id,
          createdAt,
          type,
          amount: Math.abs(amountRaw),
          merchant,
          icon,
          iconColor,
          fromAccountName,
          toAccountName,
          recurringRuleId,
          personName: rowGet(row, 'person') || undefined,
          settlesDebt: rowGet(row, 'settlesdebt') === 'yes' || undefined,
          offsetId,
          ...extras,
        });
        continue;
      }

      if (!accountName && !paidByName && !offsetId) {
        skippedInvalid += 1;
        continue;
      }
      if (type === 'expense' && !categoryName) {
        skippedInvalid += 1;
        continue;
      }

      out.push({
        id,
        createdAt,
        type,
        amount: type === 'expense' ? -Math.abs(amountRaw) : Math.abs(amountRaw),
        merchant,
        icon,
        iconColor,
        categoryName: type === 'expense' ? categoryName : undefined,
        accountName,
        recurringRuleId,
        personName: rowGet(row, 'person') || undefined,
        refundLinks: type === 'income' ? parseRefundLinks(rowGet(row, 'refundof')) : undefined,
        refundKind: type === 'income' ? parseRefundKind(rowGet(row, 'refundkind')) : undefined,
        paymentMethod: parsePaymentMethod(rowGet(row, 'paymentmethod')),
        splits: type === 'expense' ? parseNamedAmounts(rowGet(row, 'splits')) : undefined,
        shares: type === 'expense' ? parseNamedAmounts(rowGet(row, 'shares')) : undefined,
        paidByName,
        offsetId,
        ...extras,
      });
    }

    return { rows: out, skippedInvalid, warnings };
  },
};

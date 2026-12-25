import type { NamedAmount } from '../csv';
import type { PaymentMethod, RefundKind, RefundLink, Transaction, TransactionType } from '../../store/types';

export type ImportSourceId = 'auto' | 'spendt' | 'ivy' | 'cashew';

export type NormalizedImportTx = {
  id: string;
  createdAt: string;
  type: TransactionType;
  /** Already signed the SpendIt way (expense < 0, income > 0, transfer > 0). */
  amount: number;
  merchant: string;
  icon: string;
  iconColor: Transaction['iconColor'];
  categoryName?: string;
  accountName?: string;
  fromAccountName?: string;
  toAccountName?: string;
  recurringRuleId?: string;
  personName?: string;
  refundLinks?: RefundLink[];
  refundKind?: RefundKind;
  paymentMethod?: PaymentMethod;
  splits?: NamedAmount[];
  shares?: NamedAmount[];
  paidByName?: string;
  settlesDebt?: boolean;
  offsetId?: string;
  note?: string;
  tags?: string[];
};

export type AdapterParseResult = {
  rows: NormalizedImportTx[];
  skippedInvalid: number;
  warnings: string[];
};

export type ImportAdapter = {
  id: Exclude<ImportSourceId, 'auto'>;
  label: string;
  /** Short hint shown under the source picker. */
  hint: string;
  /** True when headers look like this format. */
  matchesHeaders: (normalizedHeaders: string[]) => boolean;
  parse: (csvText: string) => AdapterParseResult;
};

export type DetectedImportSource = {
  id: Exclude<ImportSourceId, 'auto'>;
  label: string;
  confidence: 'high' | 'medium' | 'low';
};

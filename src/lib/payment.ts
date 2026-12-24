import type { PaymentMethod, RefundKind, TransactionType } from '../store/types';

export const PAYMENT_METHODS: Array<{ id: PaymentMethod; label: string; icon: string }> = [
  { id: 'cash', label: 'Cash', icon: 'payments' },
  { id: 'upi', label: 'UPI', icon: 'qr_code_2' },
  { id: 'bank', label: 'Bank transfer', icon: 'account_balance' },
  { id: 'card', label: 'Card', icon: 'credit_card' },
  { id: 'cheque', label: 'Cheque', icon: 'edit_document' },
  { id: 'other', label: 'Other', icon: 'more_horiz' },
];

export function parsePaymentMethod(raw: string | null | undefined): PaymentMethod | undefined {
  const value = raw?.trim().toLowerCase();
  return PAYMENT_METHODS.find((m) => m.id === value || m.label.toLowerCase() === value)?.id;
}

export function paymentMethodName(id: PaymentMethod | undefined): string | undefined {
  return PAYMENT_METHODS.find((m) => m.id === id)?.label;
}

export function paymentRoleLabel(type: TransactionType): string {
  return type === 'income' ? 'Received via' : 'Paid via';
}

export function parseRefundKind(raw: string | null | undefined): RefundKind | undefined {
  const value = raw?.trim().toLowerCase();
  return value === 'refund' || value === 'repayment' ? value : undefined;
}

export function refundKindName(kind: RefundKind | undefined): string {
  return kind === 'repayment' ? 'Repayment' : 'Refund';
}

import type { PluginListenerHandle } from '@capacitor/core';

/** A payment Android read from a message (PaymentSms.java). */
export interface UpiSmsMessage {
  /** Also the id of the transaction made from it */
  id: string;
  amount: number;
  type: 'expense' | 'income';
  /** Empty when the message doesn't say who was paid */
  name: string;
  method: 'upi' | 'card' | 'bank';
  sender: string;
  body: string;
  timestamp: number;
  dedupeKey: string;
  /** Arrived while the app was open, so ask what it was for */
  askName: boolean;
  /** The account's balance after it ("Avl Bal"), when the message said */
  balance?: number;
  /** Missing on messages queued by version 0.3 */
  kind?: 'payment' | MoveKind;
  /** An earlier message about the other half of the same money */
  pairId?: string;
  pairSender?: string;
  pairBody?: string;
}

/** Money that went to another place of yours, so it wasn't spent. */
export type MoveKind = 'card_bill' | 'atm' | 'transfer';

/** A credit card bill (CardDue.java) */
export interface CardDueMessage {
  id: string;
  kind: 'card_due';
  amount: number;
  /** "HDFC card 1234" */
  name: string;
  /** yyyy-mm-dd */
  dueOn: string;
  body: string;
  dedupeKey: string;
}

/** A category picked on the notification of a payment, while the app was closed. */
export interface NotificationEdit {
  /** Id of the payment's transaction */
  id: string;
  categoryId: string;
  /** When it was picked, in milliseconds */
  at: number;
}

export interface UpiSmsPermissionStatus {
  sms: 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale';
}

export interface UpiSmsPlugin {
  checkPermissions(): Promise<UpiSmsPermissionStatus>;
  requestPermissions(): Promise<UpiSmsPermissionStatus>;
  /** Everything not finished yet, oldest first */
  getPending(): Promise<{ messages: (UpiSmsMessage | CardDueMessage)[] }>;
  /** Saved or dismissed, so it can be forgotten */
  finish(options: { id: string }): Promise<void>;
  /** Categories picked on notifications, not applied yet */
  getEdits(): Promise<{ edits: NotificationEdit[] }>;
  /** Applied or too old, so it can be forgotten */
  finishEdit(options: { id: string }): Promise<void>;
  addListener(
    eventName: 'upiSmsReceived',
    listenerFunc: () => void,
  ): Promise<PluginListenerHandle>;
}

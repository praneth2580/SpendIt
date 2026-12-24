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
}

export interface UpiSmsPermissionStatus {
  sms: 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale';
}

export interface UpiSmsPlugin {
  checkPermissions(): Promise<UpiSmsPermissionStatus>;
  requestPermissions(): Promise<UpiSmsPermissionStatus>;
  /** Everything not finished yet, oldest first */
  getPending(): Promise<{ messages: UpiSmsMessage[] }>;
  /** Saved or dismissed, so it can be forgotten */
  finish(options: { id: string }): Promise<void>;
  addListener(
    eventName: 'upiSmsReceived',
    listenerFunc: () => void,
  ): Promise<PluginListenerHandle>;
}

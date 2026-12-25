import {
  UpiSms,
  type CardDueMessage,
  type NotificationEdit,
  type UpiSmsMessage,
} from '../plugins/upi-sms';
import { isAndroid } from './capacitor';

export async function getUpiSmsPermissionStatus() {
  if (!isAndroid) return 'denied' as const;
  const status = await UpiSms.checkPermissions();
  return status.sms;
}

export async function requestUpiSmsPermission() {
  if (!isAndroid) return 'denied' as const;
  const status = await UpiSms.requestPermissions();
  return status.sms;
}

export async function getQueuedUpiSms(): Promise<(UpiSmsMessage | CardDueMessage)[]> {
  if (!isAndroid) return [];
  const { messages } = await UpiSms.getPending();
  return messages ?? [];
}

export async function finishUpiSms(id: string) {
  if (isAndroid) await UpiSms.finish({ id });
}

export async function getNotificationEdits(): Promise<NotificationEdit[]> {
  if (!isAndroid) return [];
  const { edits } = await UpiSms.getEdits();
  return edits ?? [];
}

export async function finishNotificationEdit(id: string) {
  if (isAndroid) await UpiSms.finishEdit({ id });
}

export function onUpiSms(handler: () => void) {
  return UpiSms.addListener('upiSmsReceived', handler);
}

import { WebPlugin } from '@capacitor/core';
import type {
  NotificationEdit,
  UpiSmsMessage,
  UpiSmsPermissionStatus,
  UpiSmsPlugin,
} from './definitions';

export class UpiSmsWeb extends WebPlugin implements UpiSmsPlugin {
  async checkPermissions(): Promise<UpiSmsPermissionStatus> {
    return { sms: 'denied' };
  }

  async requestPermissions(): Promise<UpiSmsPermissionStatus> {
    return { sms: 'denied' };
  }

  async getPending(): Promise<{ messages: UpiSmsMessage[] }> {
    return { messages: [] };
  }

  async finish(): Promise<void> {}

  async getEdits(): Promise<{ edits: NotificationEdit[] }> {
    return { edits: [] };
  }

  async finishEdit(): Promise<void> {}
}

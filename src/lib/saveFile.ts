import { Backup } from '../plugins/backup';
import { isAndroid } from './capacitor';

/** Gives the person a file. Returns false when they cancelled. */
export async function saveFile(name: string, content: string, mimeType: string): Promise<boolean> {
  if (isAndroid) {
    // The Android app can't download files the way a browser does.
    return (await Backup.saveFile({ name, mimeType, content })).saved;
  }
  const url = URL.createObjectURL(new Blob([content], { type: `${mimeType};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
  return true;
}

import { useEffect, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  deleteStoredReceipt,
  loadReceipts,
  loadTransactionIdsWithReceipts,
  saveReceipt,
  type Receipt,
} from './db';

/** Big enough to read a receipt, small enough for backups. */
const MAX_SIDE = 1600;
const QUALITY = 0.8;
const CHANGED = 'spendt:receipts-changed';

/** A phone photo is several MB; a smaller JPEG is plenty. Falls back to the original. */
async function shrink(file: Blob): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', QUALITY),
    );
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

function changed() {
  window.dispatchEvent(new Event(CHANGED));
}

export async function addReceipt(transactionId: string, file: Blob) {
  const data = await shrink(file);
  await saveReceipt({
    id: uuidv4(),
    transactionId,
    type: data.type || 'image/jpeg',
    data,
    createdAt: new Date().toISOString(),
  });
  changed();
}

export async function removeReceipt(id: string) {
  await deleteStoredReceipt(id);
  changed();
}

function useReloading<T>(load: () => Promise<T>, initial: T, key: string): T {
  const [value, setValue] = useState<{ key: string; value: T }>({ key, value: initial });
  useEffect(() => {
    let live = true;
    const reload = () =>
      void load()
        .then((next) => {
          if (live) setValue({ key, value: next });
        })
        .catch((error) => console.warn('[receipts] load failed', error));
    reload();
    window.addEventListener(CHANGED, reload);
    return () => {
      live = false;
      window.removeEventListener(CHANGED, reload);
    };
    // `load` is made from `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return value.key === key ? value.value : initial;
}

export function useReceipts(transactionId: string): Receipt[] {
  return useReloading(() => loadReceipts(transactionId), [], transactionId);
}

const NONE = new Set<string>();

export function useTransactionsWithReceipts(): Set<string> {
  return useReloading(loadTransactionIdsWithReceipts, NONE, 'all');
}

/** An address for showing the picture, released when the component goes away. */
export function useObjectUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<{ blob: Blob; url: string }>();
  useEffect(() => {
    if (!blob) return;
    const next = URL.createObjectURL(blob);
    // Deferred, so the effect doesn't render twice in a row.
    void Promise.resolve().then(() => setUrl({ blob, url: next }));
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url && url.blob === blob ? url.url : undefined;
}

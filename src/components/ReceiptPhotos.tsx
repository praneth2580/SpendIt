import { useRef, useState } from 'react';
import type { Receipt } from '../lib/db';
import { addReceipt, removeReceipt, useObjectUrl, useReceipts } from '../lib/receipts';
import BottomSheet from './BottomSheet';
import Button from './ui/Button';

function Thumbnail({ receipt, onOpen }: { receipt: Receipt; onOpen: () => void }) {
  const url = useObjectUrl(receipt.data);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Open receipt photo"
      className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-surface-2"
    >
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : null}
    </button>
  );
}

function FullPhoto({ receipt }: { receipt: Receipt }) {
  const url = useObjectUrl(receipt.data);
  return url ? (
    <img src={url} alt="Receipt" className="max-h-[70dvh] w-full rounded-xl object-contain" />
  ) : null;
}

type PhotoButtonsProps = {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
};

/** Camera and gallery, as two buttons, since a phone opens only one of them per field. */
export function PhotoButtons({ onFiles, disabled }: PhotoButtonsProps) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const take = (event: React.ChangeEvent<HTMLInputElement>) => {
    onFiles([...(event.target.files ?? [])]);
    event.target.value = '';
  };
  return (
    <div className="flex gap-2">
      <Button variant="secondary" size="sm" disabled={disabled} onClick={() => camera.current?.click()}>
        <span aria-hidden="true" className="material-symbols-outlined text-[20px]">photo_camera</span>
        Take photo
      </Button>
      <Button variant="secondary" size="sm" disabled={disabled} onClick={() => gallery.current?.click()}>
        <span aria-hidden="true" className="material-symbols-outlined text-[20px]">image</span>
        Choose
      </Button>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={take} />
      <input ref={gallery} type="file" accept="image/*" multiple hidden onChange={take} />
    </div>
  );
}

/** Photos of a saved transaction's receipt. Saved as soon as they are added. */
export default function ReceiptPhotos({ transactionId }: { transactionId: string }) {
  const receipts = useReceipts(transactionId);
  const [open, setOpen] = useState<Receipt | null>(null);
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);

  const add = async (files: File[]) => {
    setAdding(true);
    setFailed(false);
    try {
      for (const file of files) await addReceipt(transactionId, file);
    } catch (error) {
      console.warn('[receipts] add failed', error);
      setFailed(true);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div>
      <p className="section-label mb-2">Receipt</p>
      {receipts.length > 0 ? (
        <div className="hide-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
          {receipts.map((receipt) => (
            <Thumbnail key={receipt.id} receipt={receipt} onOpen={() => setOpen(receipt)} />
          ))}
        </div>
      ) : null}
      <PhotoButtons onFiles={(files) => void add(files)} disabled={adding} />
      {adding ? <p className="mt-2 text-[14px] text-muted">Saving photo…</p> : null}
      {failed ? (
        <p role="alert" className="mt-2 text-[14px] text-danger">
          That photo didn’t save. Check that the device has free storage.
        </p>
      ) : null}
      <p className="mt-2 text-[13px] text-muted">Kept on this device and in backups, not synced.</p>

      <BottomSheet open={open !== null} title="Receipt" onClose={() => setOpen(null)} maxWidthClassName="max-w-2xl">
        {open ? (
          <div className="flex flex-col gap-3 px-4 pb-4">
            <FullPhoto receipt={open} />
            <Button
              variant="danger"
              onClick={() => {
                void removeReceipt(open.id);
                setOpen(null);
              }}
            >
              Delete photo
            </Button>
          </div>
        ) : null}
      </BottomSheet>
    </div>
  );
}

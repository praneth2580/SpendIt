const EVENT = 'spendt:saved';

export type SavedDetail = { id: string; message: string };

export function announceSaved(detail: SavedDetail) {
  window.dispatchEvent(new CustomEvent<SavedDetail>(EVENT, { detail }));
}

export function onSaved(handler: (detail: SavedDetail) => void) {
  const listener = (event: Event) => handler((event as CustomEvent<SavedDetail>).detail);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

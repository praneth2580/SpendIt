import type { Records } from './merge';

const FILE_NAME = 'spendit-sync.json';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

/** The synced copy, in the app's own hidden folder in the person's Google Drive. */
export type SyncFile = {
  schemaVersion: 1;
  savedAt: string;
  records: Records;
};

/** The access ran out or was taken back. Asking Google again usually fixes it. */
export class DriveAuthError extends Error {}

async function call(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
  });
  if (response.status === 401 || response.status === 403) {
    throw new DriveAuthError(`Google Drive said ${response.status}`);
  }
  if (!response.ok) throw new Error(`Google Drive said ${response.status}`);
  return response;
}

export type DriveFileInfo = { id: string; version: string };

export async function findSyncFile(token: string): Promise<DriveFileInfo | undefined> {
  const query = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name = '${FILE_NAME}' and trashed = false`,
    fields: 'files(id,version)',
    orderBy: 'modifiedTime desc',
  });
  const response = await call(token, `${API}?${query}`);
  const { files } = (await response.json()) as { files?: DriveFileInfo[] };
  return files?.[0];
}

export async function getVersion(token: string, id: string): Promise<string> {
  const response = await call(token, `${API}/${id}?fields=version`);
  return ((await response.json()) as { version: string }).version;
}

/** Null when the file isn't a sync file, so it is replaced instead of merged. */
export async function downloadSyncFile(token: string, id: string): Promise<SyncFile | null> {
  const response = await call(token, `${API}/${id}?alt=media`);
  const file = (await response.json().catch(() => null)) as SyncFile | null;
  return file?.schemaVersion === 1 && file.records && typeof file.records === 'object' ? file : null;
}

export async function uploadSyncFile(token: string, records: Records, id?: string) {
  const file: SyncFile = { schemaVersion: 1, savedAt: new Date().toISOString(), records };
  const body = JSON.stringify(file);
  if (id) {
    await call(token, `${UPLOAD}/${id}?uploadType=media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    return;
  }
  const boundary = `spendit${Date.now()}`;
  const metadata = JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'] });
  await call(token, `${UPLOAD}?uploadType=multipart`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body:
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
      `--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`,
  });
}

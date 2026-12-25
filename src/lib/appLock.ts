import { useSyncExternalStore } from 'react';
import { AppLock } from '../plugins/app-lock';
import { isAndroid } from './capacitor';

/** Belongs to this device, so it isn't synced or backed up. */
const KEY = 'spendt:lock';
const ITERATIONS = 150_000;
/** Long enough to take a photo or sign in to Google without being locked out on return. */
const LEAVING_MS = 5 * 60_000;

export type LockConfig = {
  salt: string;
  hash: string;
  /** Number of digits, so the lock screen knows when the PIN is complete */
  length: number;
  biometric?: boolean;
  /** Time in the background before the app locks again */
  afterSeconds: number;
};

export const LOCK_AFTER_OPTIONS = [
  { seconds: 0, label: 'Right away' },
  { seconds: 60, label: 'After 1 minute' },
  { seconds: 300, label: 'After 5 minutes' },
  { seconds: 900, label: 'After 15 minutes' },
];

function read(): LockConfig | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as LockConfig | null;
    return saved?.hash && saved.salt ? saved : null;
  } catch {
    return null;
  }
}

let config = read();
let locked = config !== null;
let hiddenAt: number | undefined;
let leavingUntil = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function write(next: LockConfig | null) {
  config = next;
  if (next) localStorage.setItem(KEY, JSON.stringify(next));
  else localStorage.removeItem(KEY);
  emit();
}

export function useLockConfig(): LockConfig | null {
  return useSyncExternalStore(subscribe, () => config);
}

export function useLocked(): boolean {
  return useSyncExternalStore(subscribe, () => locked);
}

function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

async function hashPin(pin: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: Uint8Array.from(atob(salt), (c) => c.charCodeAt(0)),
      iterations: ITERATIONS,
    },
    key,
    256,
  );
  return toBase64(bits);
}

export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

/** Turns the lock on, or changes the PIN, keeping the other choices. */
export async function setPin(pin: string) {
  if (!isValidPin(pin)) throw new Error('Use 4 to 6 digits.');
  const salt = toBase64(crypto.getRandomValues(new Uint8Array(16)));
  write({
    afterSeconds: 0,
    ...config,
    salt,
    hash: await hashPin(pin, salt),
    length: pin.length,
  });
}

export async function checkPin(pin: string): Promise<boolean> {
  return config !== null && (await hashPin(pin, config.salt)) === config.hash;
}

export function setLockOptions(change: Partial<Pick<LockConfig, 'biometric' | 'afterSeconds'>>) {
  if (config) write({ ...config, ...change });
}

export function turnOffLock() {
  write(null);
  unlock();
}

export function unlock() {
  locked = false;
  emit();
}

/**
 * For a camera, file picker or Google sign-in: coming back from it doesn't lock the app.
 * Called before leaving.
 */
export function allowLeaving() {
  leavingUntil = Date.now() + LEAVING_MS;
}

export async function canUseBiometric(): Promise<boolean> {
  if (!isAndroid) return false;
  try {
    return (await AppLock.isAvailable()).available;
  } catch {
    return false;
  }
}

/** Resolves true when the fingerprint or face was recognised. */
export async function unlockWithBiometric(): Promise<boolean> {
  allowLeaving();
  try {
    await AppLock.authenticate({ title: 'Unlock SpendIt' });
    unlock();
    return true;
  } catch {
    return false;
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      return;
    }
    const away = hiddenAt === undefined ? 0 : Date.now() - hiddenAt;
    const leaving = Date.now() < leavingUntil;
    hiddenAt = undefined;
    leavingUntil = 0;
    if (config && !locked && !leaving && away >= config.afterSeconds * 1000) {
      locked = true;
      emit();
    }
  });
  // Choosing a file opens another app.
  document.addEventListener(
    'click',
    (event) => {
      if ((event.target as HTMLElement | null)?.closest?.('input[type="file"]')) allowLeaving();
    },
    true,
  );
}

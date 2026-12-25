import { Capacitor } from '@capacitor/core';
import { GoogleDrive } from '../../plugins/google-drive';
import { isAndroid } from '../capacitor';

/** Only the app's own hidden folder, not the person's files. */
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const WEB_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
/** Renew a little before Google's hour is up. */
const EARLY_MS = 5 * 60 * 1000;

/** Google needs the person to sign in or agree, which only a tap may start. */
export class NeedsSignInError extends Error {}

export type SyncAvailability = 'ready' | 'not-set-up' | 'unsupported';

export function getSyncAvailability(): SyncAvailability {
  if (isAndroid) return 'ready';
  if (Capacitor.isNativePlatform()) return 'unsupported';
  return WEB_CLIENT_ID ? 'ready' : 'not-set-up';
}

type TokenClient = { requestAccessToken: (options?: { prompt?: string }) => void };
type TokenResponse = { access_token?: string; expires_in?: number; error?: string };
type GoogleAccounts = {
  oauth2: {
    initTokenClient: (config: {
      client_id: string;
      scope: string;
      callback: (response: TokenResponse) => void;
      error_callback?: (error: { type: string }) => void;
    }) => TokenClient;
    revoke: (token: string, done?: () => void) => void;
  };
};

const TOKEN_KEY = 'spendt:google-token';

type WebToken = { value: string; expiresAt: number };

/** Kept for its hour, so reloading the page doesn't mean signing in again. */
let webToken: WebToken | undefined = readWebToken();
let gsi: Promise<GoogleAccounts> | undefined;

function readWebToken(): WebToken | undefined {
  try {
    return (JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null') as WebToken | null) ?? undefined;
  } catch {
    return undefined;
  }
}

function keepWebToken(token: WebToken | undefined) {
  webToken = token;
  try {
    if (token) localStorage.setItem(TOKEN_KEY, JSON.stringify(token));
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Kept until the page is closed.
  }
}

function loadGoogleScript(): Promise<GoogleAccounts> {
  gsi ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => {
      const google = (window as unknown as { google?: { accounts: GoogleAccounts } }).google;
      if (google) resolve(google.accounts);
      else reject(new Error('Google sign-in did not load'));
    };
    script.onerror = () => {
      gsi = undefined;
      reject(new Error('Could not reach Google. Check the connection.'));
    };
    document.head.appendChild(script);
  });
  return gsi;
}

async function getWebToken(interactive: boolean): Promise<string> {
  if (webToken && webToken.expiresAt - EARLY_MS > Date.now()) return webToken.value;
  // A browser only opens Google's window right after a tap.
  if (!interactive || !WEB_CLIENT_ID) throw new NeedsSignInError('Sign in to Google again');
  const accounts = await loadGoogleScript();
  return new Promise((resolve, reject) => {
    const client = accounts.oauth2.initTokenClient({
      client_id: WEB_CLIENT_ID,
      scope: SCOPE,
      callback: (response) => {
        if (!response.access_token) {
          reject(new NeedsSignInError(response.error ?? 'Google sign-in was cancelled'));
          return;
        }
        keepWebToken({
          value: response.access_token,
          expiresAt: Date.now() + (response.expires_in ?? 3600) * 1000,
        });
        resolve(response.access_token);
      },
      error_callback: (error) => reject(new NeedsSignInError(`Google sign-in ${error.type}`)),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export async function getAccessToken(interactive: boolean): Promise<string> {
  if (!isAndroid) return getWebToken(interactive);
  try {
    return (await GoogleDrive.authorize({ interactive })).accessToken;
  } catch (error) {
    if ((error as { code?: string }).code === 'NEEDS_SIGN_IN') {
      throw new NeedsSignInError('Sign in to Google again');
    }
    throw error;
  }
}

/** After Google turned a token down, so the next one is fresh. */
export async function forgetAccessToken(token: string) {
  if (isAndroid) await GoogleDrive.clearToken({ token }).catch(() => undefined);
  else keepWebToken(undefined);
}

/** Takes back the app's access to Drive. The synced copy stays there. */
export async function revokeAccess(token: string) {
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
    method: 'POST',
  }).catch(() => undefined);
  await forgetAccessToken(token);
}

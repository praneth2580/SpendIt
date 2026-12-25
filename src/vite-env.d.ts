/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** OAuth client id for Google Drive sync in the browser. Android needs none. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}

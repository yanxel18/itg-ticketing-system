/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Application title shown in the sidebar and browser tab. */
  readonly VITE_APP_TITLE?: string;
  /** Sidebar subtitle under the app title. */
  readonly VITE_APP_SUBTITLE?: string;
  /** GraphQL endpoint (default: /graphql, proxied in dev and by nginx). */
  readonly VITE_API_URL?: string;
  /** Username pre-filled in the sign-in modal placeholder. */
  readonly VITE_DEFAULT_LOGIN_USERNAME?: string;
  /** Base path the app is served under (default '/', e.g. '/ticketing/'). */
  readonly VITE_BASE_PATH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
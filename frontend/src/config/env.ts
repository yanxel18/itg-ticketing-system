/**
 * Environment-driven configuration.
 *
 * All changeable frontend values come from Vite env variables
 * (`VITE_*`, defined in `frontend/.env*` files) with safe defaults, so a
 * deployment can rebrand or re-point the app without code changes.
 */

function env(key: string, fallback: string): string {
  const value = import.meta.env[key as keyof ImportMetaEnv];
  return typeof value === 'string' && value.trim() !== '' ? value : fallback;
}

export const APP_TITLE = env('VITE_APP_TITLE', 'AcmeCorp ITSM');
export const APP_SUBTITLE = env('VITE_APP_SUBTITLE', 'Enterprise Workspace');
export const API_URL = env('VITE_API_URL', '/graphql');
export const DEFAULT_LOGIN_EMAIL = env('VITE_DEFAULT_LOGIN_EMAIL', 'admin@acmecorp.com');
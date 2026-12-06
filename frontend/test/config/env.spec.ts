import { afterEach, describe, expect, it, vi } from 'vitest';

describe('config/env', () => {
  afterEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it('uses defaults when no env vars are set', async () => {
    vi.stubEnv('VITE_APP_TITLE', '');
    vi.stubEnv('VITE_APP_SUBTITLE', '');
    vi.stubEnv('VITE_API_URL', '');
    vi.stubEnv('VITE_DEFAULT_LOGIN_EMAIL', '');
    const { APP_TITLE, APP_SUBTITLE, API_URL, DEFAULT_LOGIN_EMAIL } = await import('../../src/config/env');
    expect(APP_TITLE).toBe('AcmeCorp ITSM');
    expect(APP_SUBTITLE).toBe('Enterprise Workspace');
    expect(API_URL).toBe('/graphql');
    expect(DEFAULT_LOGIN_EMAIL).toBe('admin@acmecorp.com');
  });

  it('prefers env values over defaults', async () => {
    vi.stubEnv('VITE_APP_TITLE', 'ITG Ticketing');
    vi.stubEnv('VITE_APP_SUBTITLE', 'Support Portal');
    vi.stubEnv('VITE_API_URL', '/ticketing-api/v1/graphql');
    vi.stubEnv('VITE_DEFAULT_LOGIN_EMAIL', 'help@itg.example');
    const { APP_TITLE, APP_SUBTITLE, API_URL, DEFAULT_LOGIN_EMAIL } = await import('../../src/config/env');
    expect(APP_TITLE).toBe('ITG Ticketing');
    expect(APP_SUBTITLE).toBe('Support Portal');
    expect(API_URL).toBe('/ticketing-api/v1/graphql');
    expect(DEFAULT_LOGIN_EMAIL).toBe('help@itg.example');
  });

  it('treats whitespace-only values as unset', async () => {
    vi.stubEnv('VITE_APP_TITLE', '   ');
    const { APP_TITLE } = await import('../../src/config/env');
    expect(APP_TITLE).toBe('AcmeCorp ITSM');
  });
});
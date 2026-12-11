import { describe, it, expect, beforeEach, vi } from 'vitest';

const store = { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() };
Object.defineProperty(globalThis, 'localStorage', { value: store, writable: true });

describe('api client token helpers', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('getToken reads from localStorage', async () => {
    store.getItem.mockReturnValue('abc');
    const { getToken } = await import('../../src/api/client');
    expect(getToken()).toBe('abc');
    expect(store.getItem).toHaveBeenCalledWith('itsm.token');
    // Generous timeout: this is the first test in the file, so it pays the
    // cold transform of the whole @apollo/client import chain — 4-5.5 s on
    // this desktop depending on load (documented borderline flake since the
    // Poppins task; the later tests re-import from a warm cache in ~10 ms).
  }, 20_000);

  it('setToken stores and removes', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('xyz');
    expect(store.setItem).toHaveBeenCalledWith('itsm.token', 'xyz');
    setToken(null);
    expect(store.removeItem).toHaveBeenCalledWith('itsm.token');
  });

  it('exports a configured ApolloClient', async () => {
    const { apolloClient } = await import('../../src/api/client');
    expect(apolloClient).toBeDefined();
    expect(apolloClient.query).toBeInstanceOf(Function);
  });

  it('getToken returns null when no token stored', async () => {
    store.getItem.mockReturnValue(null);
    const { getToken } = await import('../../src/api/client');
    expect(getToken()).toBeNull();
  });

  it('setToken is a no-op when localStorage is unavailable', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    // @ts-expect-error simulate SSR / privacy mode
    delete globalThis.localStorage;
    vi.resetModules();
    const { setToken } = await import('../../src/api/client');
    expect(() => setToken('x')).not.toThrow();
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
  });

  it('auth link runs before the http link in the chain', async () => {
    store.getItem.mockReturnValue('abc');
    const { apolloClient } = await import('../../src/api/client');
    const { execute, gql } = await import('@apollo/client');
    const { firstValueFrom } = await import('rxjs');
    // The http link errors on the relative URI in jsdom, but the auth link
    // must have executed first (token read) without throwing.
    let errored = false;
    try {
      await firstValueFrom(
        execute(
          apolloClient.link as never,
          { query: gql`query Probe { __typename }` },
          apolloClient as never,
        ),
      );
    } catch {
      errored = true;
    }
    expect(errored).toBe(true);
    expect(store.getItem).toHaveBeenCalled();
  });
});
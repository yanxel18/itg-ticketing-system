import { describe, it, expect, vi } from 'vitest';
import { buildCorsOrigin } from '../src/cors';

function call(
  origin: string | undefined,
  env: NodeJS.ProcessEnv,
): { err: Error | null; allow?: boolean } {
  let result: { err: Error | null; allow?: boolean } = { err: null };
  buildCorsOrigin(env)(origin, (err, allow) => {
    result = { err: err as any, allow };
  });
  return result;
}

describe('buildCorsOrigin', () => {
  const baseEnv: NodeJS.ProcessEnv = {};

  it('allows requests without an Origin header', () => {
    const { err, allow } = call(undefined, baseEnv);
    expect(err).toBeNull();
    expect(allow).toBe(true);
  });

  it('allows localhost/127.0.0.1 on any port', () => {
    for (const origin of [
      'http://localhost:5173',
      'http://localhost',
      'http://127.0.0.1:8080',
      'https://localhost:3000',
    ]) {
      const { err, allow } = call(origin, baseEnv);
      expect(err).toBeNull();
      expect(allow).toBe(true);
    }
  });

  it('rejects foreign origins', () => {
    const { err, allow } = call('http://evil.example.com', baseEnv);
    expect(err).toBeInstanceOf(Error);
    expect(allow).toBe(false);
  });

  it('rejects lookalike hosts (e.g. localhost.evil.com)', () => {
    const { allow } = call('http://localhost.evil.com', baseEnv);
    expect(allow).toBe(false);
  });

  it('allows explicit CORS_ORIGINS entries', () => {
    const env = { CORS_ORIGINS: 'https://itsm.acmecorp.com, https://ops.acmecorp.com ' };
    const ok = call('https://itsm.acmecorp.com', env);
    expect(ok.allow).toBe(true);
    const ok2 = call('https://ops.acmecorp.com', env);
    expect(ok2.allow).toBe(true);
    const bad = call('https://other.example.com', env);
    expect(bad.allow).toBe(false);
  });

  it('denies localhost origins when CORS_ALLOW_LOCALHOST=false', () => {
    const env = { CORS_ALLOW_LOCALHOST: 'false' };
    for (const origin of ['http://localhost:5173', 'http://127.0.0.1:8080']) {
      const { err, allow } = call(origin, env);
      expect(err).toBeInstanceOf(Error);
      expect(allow).toBe(false);
    }
  });

  it('treats any non-"false" value as allowing localhost (default convenience)', () => {
    for (const value of [undefined, 'true', '']) {
      const env: NodeJS.ProcessEnv =
        value === undefined ? {} : { CORS_ALLOW_LOCALHOST: value };
      const { allow } = call('http://localhost:5173', env);
      expect(allow).toBe(true);
    }
  });

  it('reads the allowlist from the provided env, not global process.env', () => {
    // Empty CORS_ORIGINS in the passed env => foreign origin denied even if
    // process.env happened to define it.
    vi.stubEnv('CORS_ORIGINS', 'https://should-not-be-seen.com');
    const { allow } = call('https://should-not-be-seen.com', {});
    expect(allow).toBe(false);
    vi.unstubAllEnvs();
  });
});
import { describe, it, expect } from 'vitest';
import {
  buildContentSecurityPolicy,
  buildHelmetOptions,
} from '../../src/security-headers';

describe('buildContentSecurityPolicy', () => {
  it('locks scripts and objects down in production', () => {
    const csp = buildContentSecurityPolicy({ NODE_ENV: 'production' });
    const d = csp.directives;
    expect(d['default-src']).toEqual(["'self'"]);
    expect(d['script-src']).toEqual(["'self'"]);
    expect(d['object-src']).toEqual(["'none'"]);
    expect(d['frame-ancestors']).toEqual(["'self'"]);
    expect(d['base-uri']).toEqual(["'self'"]);
    expect(d['form-action']).toEqual(["'self'"]);
  });

  it('allows inline styles (theme boot script + React inline styles)', () => {
    const csp = buildContentSecurityPolicy({ NODE_ENV: 'production' });
    expect(csp.directives['style-src']).toEqual(["'self'", "'unsafe-inline'"]);
    // ...but never inline/eval scripts.
    expect(csp.directives['script-src']).not.toContain("'unsafe-inline'");
    expect(csp.directives['script-src']).not.toContain("'unsafe-eval'");
  });

  it('omits the Vite dev origin in production', () => {
    const csp = buildContentSecurityPolicy({ NODE_ENV: 'production' });
    expect(csp.directives['connect-src']).not.toContain('http://localhost:5173');
  });

  it('adds the Vite dev origin outside production', () => {
    const csp = buildContentSecurityPolicy({});
    expect(csp.directives['connect-src']).toContain('http://localhost:5173');
  });

  it('appends CSP_CONNECT_SRC entries verbatim', () => {
    const csp = buildContentSecurityPolicy({
      NODE_ENV: 'production',
      CSP_CONNECT_SRC: 'https://api.example.com, https://logs.example.com',
    })!;
    expect(csp.directives['connect-src']).toEqual([
      "'self'",
      'https://api.example.com',
      'https://logs.example.com',
    ]);
  });

  it('ignores blank CSP_CONNECT_SRC entries', () => {
    const csp = buildContentSecurityPolicy({
      NODE_ENV: 'production',
      CSP_CONNECT_SRC: ' , ,',
    });
    expect(csp.directives['connect-src']).toEqual(["'self'"]);
  });

  it('does not force HTTPS upgrades in development', () => {
    // The API is documented as reachable over plaintext HTTP on LAN/Tailscale
    // IPs; `upgrade-insecure-requests` would break that outright.
    const dev = buildContentSecurityPolicy({});
    expect(dev.directives['upgrade-insecure-requests']).toBeUndefined();

    const prod = buildContentSecurityPolicy({ NODE_ENV: 'production' });
    expect(prod.directives['upgrade-insecure-requests']).toEqual([]);
  });

  it('opts out of helmet defaults so the directive list is exactly ours', () => {
    expect(buildContentSecurityPolicy({}).useDefaults).toBe(false);
  });
});

describe('buildHelmetOptions', () => {
  it('enables HSTS only in production', () => {
    expect(buildHelmetOptions({ NODE_ENV: 'production' }).strictTransportSecurity).toMatchObject({
      maxAge: 31_536_000,
      includeSubDomains: true,
    });
    expect(buildHelmetOptions({}).strictTransportSecurity).toBe(false);
  });

  it('always denies framing and hides the framework fingerprint', () => {
    const o = buildHelmetOptions({});
    expect(o.frameguard).toEqual({ action: 'deny' });
    expect(o.hidePoweredBy).toBe(true);
    expect(o.noSniff).toBe(true);
    expect(o.referrerPolicy).toEqual({ policy: 'no-referrer' });
    expect(o.crossOriginOpenerPolicy).toEqual({ policy: 'same-origin' });
  });
});

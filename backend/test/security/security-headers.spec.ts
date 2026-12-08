import http from 'node:http';
import { describe, it, expect } from 'vitest';
import { buildHelmetOptions } from '../../src/security-headers';

describe('buildHelmetOptions', () => {
  it('enables HSTS only in production', () => {
    // HSTS pins HTTPS for a domain; issuing it from a plaintext origin would
    // make browsers refuse the documented LAN/Tailscale access.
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
    expect(o.crossOriginResourcePolicy).toEqual({ policy: 'same-origin' });
  });

  it('never allows inline or eval scripts in its own policy', () => {
    const d = buildHelmetOptions({}).contentSecurityPolicy;
    const directives = (d as { directives: Record<string, unknown[]> }).directives;
    expect(directives['script-src']).toEqual(["'self'"]);
    expect(directives['object-src']).toEqual(["'none'"]);
  });

  it('keeps the policy identical apart from the TLS-only directive', () => {
    const dev = buildHelmetOptions({});
    const prod = buildHelmetOptions({ NODE_ENV: 'production' });
    const devD = (dev.contentSecurityPolicy as { directives: Record<string, unknown[]> }).directives;
    const prodD = (prod.contentSecurityPolicy as { directives: Record<string, unknown[]> }).directives;
    expect(devD).not.toHaveProperty('upgrade-insecure-requests');
    expect(prodD['upgrade-insecure-requests']).toEqual([]);
    expect({ ...devD, 'upgrade-insecure-requests': [] }).toEqual(prodD);
  });
});

/**
 * The tests above pin the option objects. These pin what a browser actually
 * receives — the only thing that matters, and the way to catch a helmet
 * upgrade silently changing behaviour.
 */
describe('security headers on a real response', () => {
  async function headersFor(env: NodeJS.ProcessEnv): Promise<Headers> {
    const { securityHeaders } = await import('../../src/security-headers');
    const middleware = securityHeaders(env);

    return new Promise<Headers>((resolve, reject) => {
      const server = http.createServer((req, res) => {
        middleware(req, res, () => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('{}');
        });
      });

      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (!addr || typeof addr === 'string') {
          server.close();
          reject(new Error('no port'));
          return;
        }
        fetch(`http://127.0.0.1:${addr.port}/`)
          .then(async (r) => {
            await r.arrayBuffer();
            resolve(r.headers);
          })
          .catch(reject)
          .finally(() => server.close());
      });
    });
  }

  it('sets the enforced headers on every response', async () => {
    const h = await headersFor({});
    expect(h.get('x-content-type-options')).toBe('nosniff');
    expect(h.get('x-frame-options')).toBe('DENY');
    expect(h.get('referrer-policy')).toBe('no-referrer');
    expect(h.get('cross-origin-opener-policy')).toBe('same-origin');
    expect(h.get('x-dns-prefetch-control')).toBe('off');
    expect(h.get('content-security-policy')).toContain("object-src 'none'");
  });

  it('withholds HSTS and upgrade-insecure-requests outside production', async () => {
    const dev = await headersFor({});
    expect(dev.get('strict-transport-security')).toBeNull();
    expect(dev.get('content-security-policy')).not.toContain('upgrade-insecure-requests');
  });

  it('adds HSTS and upgrade-insecure-requests in production', async () => {
    const prod = await headersFor({ NODE_ENV: 'production' });
    expect(prod.get('strict-transport-security')).toContain('max-age=31536000');
    expect(prod.get('content-security-policy')).toContain('upgrade-insecure-requests');
  });
});
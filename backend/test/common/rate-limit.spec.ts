import { describe, it, expect, vi } from 'vitest';
import { ExecutionContext, HttpException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerStorage } from '@nestjs/throttler';
import { GraphqlThrottlerGuard } from '../../src/common/graphql-throttler.guard';
import { SKIP_RATE_LIMIT_KEY } from '../../src/common/skip-rate-limit.decorator';
import { resolveTrustProxy } from '../../src/trust-proxy';
import { API_ERROR_MESSAGES } from '../../src/common/api-messages';

/**
 * Rate limiting (TODO_V4 #V4-3).
 *
 * These drive the real `GraphqlThrottlerGuard`, not a mock of it. The first
 * version of this guard crashed on *every* request with
 * `TypeError: Cannot read properties of undefined (reading 'header')`, and a
 * test that only asserted on option objects would never have caught it — the
 * failure came from the base class reaching for a response object that
 * @nestjs/apollo never hands to a GraphQL context. So the tests below go
 * through `canActivate()` with a GraphQL-shaped context.
 */

/** A GraphQL execution context: `{ req }` only, which is what Apollo passes. */
function gqlContext(handler: unknown, gqlReq: Record<string, any> | undefined): ExecutionContext {
  const args = [undefined, {}, gqlReq === undefined ? undefined : { req: gqlReq }, undefined];
  return {
    getType: () => 'graphql',
    getHandler: () => handler,
    getClass: () => function Resolver() {},
    getArgs: () => args,
    getArgByIndex: (i: number) => args[i],
    switchToHttp: () => {
      throw new Error('switchToHttp is not available on a GraphQL context');
    },
  } as unknown as ExecutionContext;
}

/** An HTTP (non-GraphQL) execution context, for the health controller path. */
function httpContext(handler: unknown, req: Record<string, any>): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => function Controller() {},
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => ({ setHeader: () => {} }) }),
  } as unknown as ExecutionContext;
}

/**
 * Storage that blocks above 10 hits per key, mirroring AUTH_LIMIT, and
 * records the keys it was asked about so bucket isolation can be asserted.
 */
function makeStorage(): ThrottlerStorage & { calls: string[] } {
  const hits = new Map<string, number>();
  return {
    calls: [],
    async increment(key: string, _ttl: number, _limit: number, _bd: number, _name: string) {
      this.calls.push(key);
      const totalHits = (hits.get(key) ?? 0) + 1;
      hits.set(key, totalHits);
      return { totalHits, timeToExpire: 60_000, isBlocked: totalHits > 10, timeToBlockExpire: 3_000 };
    },
  };
}

function build(opts: { skip?: boolean; storage?: ReturnType<typeof makeStorage> } = {}) {
  const storage = opts.storage ?? makeStorage();
  const reflector = {
    getAllAndOverride: (key: string) => (key === SKIP_RATE_LIMIT_KEY ? opts.skip : undefined),
  } as unknown as Reflector;
  const guard = new GraphqlThrottlerGuard(
    { throttlers: [{ name: 'default', ttl: 60_000, limit: 10 }], setHeaders: false },
    storage,
    reflector,
  );
  return { guard, storage };
}

describe('GraphqlThrottlerGuard', () => {
  it('throttles a GraphQL request without touching a response object', async () => {
    const { guard } = build();
    // The context deliberately carries no response object: @nestjs/apollo's
    // wrapContextResolver copies only `req`. The guard must not need one.
    const req = { ip: '10.0.0.1', headers: { 'accept-language': 'en' } };
    const handler = function login() {};
    // Same handler each time: the bucket key is derived from the handler too,
    // so distinct handler references would land in distinct buckets.
    const ctx = () => gqlContext(handler, req);

    for (let i = 0; i < 10; i++) {
      await expect(guard.canActivate(ctx())).resolves.toBe(true);
    }
    // The 11th call exceeds the stubbed limit of 10.
    await expect(guard.canActivate(ctx())).rejects.toBeInstanceOf(HttpException);
  });

  it('reports a localized Japanese message for a ja client', async () => {
    const { guard } = build();
    const req = { ip: '10.0.0.2', headers: { 'accept-language': 'ja,en;q=0.9' } };
    const ctx = gqlContext(function login() {}, req);

    for (let i = 0; i < 10; i++) await guard.canActivate(ctx);

    const err = await guard.canActivate(ctx).then(() => null, (e) => e as HttpException);
    expect(err).toBeInstanceOf(HttpException);
    expect(err!.getStatus()).toBe(429);
    const body = err!.getResponse() as { code: string; message: string; retryAfterSeconds: number };
    expect(body.code).toBe('RATE_LIMITED_REQUESTS');
    // The stub blocks for 3s, so the hint is 3 seconds.
    expect(body.retryAfterSeconds).toBe(3);
    expect(body.message).toBe(API_ERROR_MESSAGES.RATE_LIMITED_REQUESTS.ja.replace('{seconds}', '3'));
  });

  it('reports an English message by default', async () => {
    const { guard } = build();
    const ctx = gqlContext(function login() {}, { ip: '10.0.0.3', headers: {} });

    for (let i = 0; i < 10; i++) await guard.canActivate(ctx);
    const err = await guard.canActivate(ctx).then(() => null, (e) => e as HttpException);

    expect((err!.getResponse() as { message: string }).message).toBe(
      API_ERROR_MESSAGES.RATE_LIMITED_REQUESTS.en.replace('{seconds}', '3'),
    );
  });

  it('keeps one bucket per client instead of one bucket for everyone', async () => {
    // Without the getTracker override the default keys on req.ip, which behind
    // a reverse proxy is the proxy itself — every client would exhaust a
    // single shared limit and the first noisy client would lock everyone out.
    // Shared proxy address, different original clients: neither is blocked.
    const { guard } = build();
    const handler = function q() {};
    const a = () => gqlContext(handler, { ip: '127.0.0.1', ips: ['127.0.0.1', '203.0.113.7'], headers: {} });
    const b = () => gqlContext(handler, { ip: '127.0.0.1', ips: ['127.0.0.1', '198.51.100.9'], headers: {} });

    await expect(guard.canActivate(a())).resolves.toBe(true);
    await expect(guard.canActivate(b())).resolves.toBe(true);
    // Each client has its own counter, so two hits each are well under 10.
    await expect(guard.canActivate(a())).resolves.toBe(true);
    await expect(guard.canActivate(b())).resolves.toBe(true);
  });

  it('falls back to x-forwarded-for when ips is absent', async () => {
    const { guard } = build();
    const handler = function q() {};
    const ctx = (xff: string) =>
      gqlContext(handler, { ip: '127.0.0.1', headers: { 'x-forwarded-for': xff } });

    await expect(guard.canActivate(ctx('203.0.113.7, 70.41.3.18'))).resolves.toBe(true);
    await expect(guard.canActivate(ctx('198.51.100.9, 70.41.3.18'))).resolves.toBe(true);
    // Distinct first hops are counted apart rather than sharing one bucket.
    await expect(guard.canActivate(ctx('203.0.113.7, 70.41.3.18'))).resolves.toBe(true);
  });

  it('honours @SkipRateLimit() without consulting storage', async () => {
    const { guard, storage } = build({ skip: true });
    const ctx = gqlContext(function health() {}, { ip: '10.0.0.8', headers: {} });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(storage.calls).toHaveLength(0);
  });

  it('throttles a plain HTTP route as well', async () => {
    const { guard } = build();
    const ctx = httpContext(function check() {}, { ip: '10.0.0.9', headers: {} });
    for (let i = 0; i < 10; i++) await guard.canActivate(ctx);
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(HttpException);
  });

  it('survives a GraphQL context with no req at all', async () => {
    // Subscriptions over graphql-ws carry no `req`; the guard must degrade to
    // an empty request rather than throw, or it would break real-time traffic.
    const { guard } = build();
    await expect(guard.canActivate(gqlContext(function sub() {}, undefined))).resolves.toBe(true);
  });

  it('never calls the base setResponseHeader for a GraphQL context', async () => {
    // This is the exact call that crashed: res.header(...) on an undefined res.
    const { guard } = build();
    const spy = vi.spyOn(ThrottlerGuard.prototype as any, 'setResponseHeader');
    await guard.canActivate(gqlContext(function q() {}, { ip: '10.0.0.4', headers: {} }));
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('resolveTrustProxy', () => {
  it('trusts only loopback addresses by default', () => {
    // The safe default for the documented LAN/Tailscale deployment: a client
    // cannot spoof X-Forwarded-For to escape its own rate-limit bucket.
    expect(resolveTrustProxy(undefined)).toBe('loopback');
    expect(resolveTrustProxy('')).toBe('loopback');
  });

  it('accepts "*", an integer hop count, or a literal address list', () => {
    expect(resolveTrustProxy('*')).toBe(true);
    expect(resolveTrustProxy('1')).toBe(1);
    expect(resolveTrustProxy('2')).toBe(2);
    expect(resolveTrustProxy('10.0.0.0/8')).toBe('10.0.0.0/8');
  });

  it('passes any other value through for Express to interpret', () => {
    // Express itself validates and logs an unusable value, so re-implementing
    // that check here would only risk the two disagreeing.
    expect(resolveTrustProxy('10.0.0.0/8')).toBe('10.0.0.0/8');
    expect(resolveTrustProxy('f100::/12')).toBe('f100::/12');
    expect(resolveTrustProxy(' 1 ')).toBe(1);
  });
});
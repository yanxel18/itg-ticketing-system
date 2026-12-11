import { describe, it, expect, vi } from 'vitest';
import {
  extractBearerToken,
  extractBearerHeader,
  createWsOnConnect,
  createWsOnDisconnect,
  buildGraphqlContext,
} from '../../src/realtime/ws-auth';
import { JwtService } from '@nestjs/jwt';

function fakeJwt(verifyImpl: (token: string) => Promise<any>): JwtService {
  return { verifyAsync: vi.fn(verifyImpl) } as unknown as JwtService;
}

describe('extractBearerToken', () => {
  it('reads a "Bearer <token>" authorization param', () => {
    expect(extractBearerToken({ authorization: 'Bearer abc' })).toBe('abc');
  });

  it('reads a bare token (no Bearer prefix)', () => {
    expect(extractBearerToken({ authorization: 'abc' })).toBe('abc');
  });

  it('returns undefined for missing / non-object / non-string params', () => {
    expect(extractBearerToken(undefined)).toBeUndefined();
    expect(extractBearerToken(null)).toBeUndefined();
    expect(extractBearerToken('nope')).toBeUndefined();
    expect(extractBearerToken({})).toBeUndefined();
    expect(extractBearerToken({ authorization: 123 })).toBeUndefined();
  });

  it('returns undefined for an empty or "Bearer "-only value', () => {
    expect(extractBearerToken({ authorization: '' })).toBeUndefined();
    expect(extractBearerToken({ authorization: 'Bearer ' })).toBeUndefined();
  });
});

describe('extractBearerHeader', () => {
  it('normalizes to the Bearer header form', () => {
    expect(extractBearerHeader({ authorization: 'abc' })).toBe('Bearer abc');
    expect(extractBearerHeader({ authorization: 'Bearer abc' })).toBe('Bearer abc');
  });

  it('returns undefined when there is no token', () => {
    expect(extractBearerHeader({})).toBeUndefined();
  });
});

describe('createWsOnConnect', () => {
  it('accepts a connection with a valid token', async () => {
    const onConnect = createWsOnConnect(fakeJwt(async () => ({ sub: 'u1' })));
    await expect(onConnect({ connectionParams: { authorization: 'Bearer good' } })).resolves.toBe(true);
  });

  it('rejects a connection with no token (close 4403)', async () => {
    const verify = vi.fn();
    const onConnect = createWsOnConnect(fakeJwt(verify));
    await expect(onConnect({ connectionParams: {} })).resolves.toBe(false);
    await expect(onConnect({})).resolves.toBe(false);
    // No token → the JWT is never even verified.
    expect(verify).not.toHaveBeenCalled();
  });

  it('rejects a connection with an invalid or expired token', async () => {
    const onConnect = createWsOnConnect(
      fakeJwt(async () => {
        throw new Error('jwt malformed');
      }),
    );
    await expect(onConnect({ connectionParams: { authorization: 'Bearer bad' } })).resolves.toBe(false);
  });

  it('accepts a bare token (no Bearer prefix)', async () => {
    const onConnect = createWsOnConnect(fakeJwt(async () => ({ sub: 'u1' })));
    await expect(onConnect({ connectionParams: { authorization: 'good' } })).resolves.toBe(true);
  });
});

describe('createWsOnConnect — presence hooks (V6-4)', () => {
  it('calls onAuthorized with the connection context and the verified sub', async () => {
    const onAuthorized = vi.fn();
    const onConnect = createWsOnConnect(fakeJwt(async () => ({ sub: 'u1' })), onAuthorized);
    const ctx = { connectionParams: { authorization: 'Bearer good' } };
    await expect(onConnect(ctx)).resolves.toBe(true);
    expect(onAuthorized).toHaveBeenCalledWith(ctx, 'u1');
  });

  it('does not call the hook when the connection is rejected', async () => {
    const onAuthorized = vi.fn();
    const noToken = createWsOnConnect(fakeJwt(async () => ({ sub: 'u1' })), onAuthorized);
    await noToken({ connectionParams: {} });
    const badToken = createWsOnConnect(
      fakeJwt(async () => {
        throw new Error('expired');
      }),
      onAuthorized,
    );
    await badToken({ connectionParams: { authorization: 'Bearer bad' } });
    expect(onAuthorized).not.toHaveBeenCalled();
  });

  it('accepts the connection but skips the hook when the payload carries no usable sub', async () => {
    for (const payload of [{}, { sub: 42 }, { sub: '' }, null]) {
      const onAuthorized = vi.fn();
      const onConnect = createWsOnConnect(fakeJwt(async () => payload), onAuthorized);
      await expect(
        onConnect({ connectionParams: { authorization: 'Bearer good' } }),
      ).resolves.toBe(true);
      expect(onAuthorized).not.toHaveBeenCalled();
    }
  });

  it('a throwing hook never locks the caller out — the connection is still accepted', async () => {
    const onAuthorized = vi.fn(() => {
      throw new Error('registry exploded');
    });
    const onConnect = createWsOnConnect(fakeJwt(async () => ({ sub: 'u1' })), onAuthorized);
    await expect(
      onConnect({ connectionParams: { authorization: 'Bearer good' } }),
    ).resolves.toBe(true);
  });
});

describe('createWsOnDisconnect', () => {
  it('invokes the handler with the connection context', () => {
    const onDisconnected = vi.fn();
    const onDisconnect = createWsOnDisconnect(onDisconnected);
    const ctx = { extra: { presenceConnId: 'c1' } };
    onDisconnect(ctx);
    expect(onDisconnected).toHaveBeenCalledWith(ctx);
  });

  it('swallows a throwing handler (best-effort teardown)', () => {
    const onDisconnect = createWsOnDisconnect(() => {
      throw new Error('boom');
    });
    expect(() => onDisconnect({})).not.toThrow();
  });

  it('is a no-op without a handler', () => {
    expect(() => createWsOnDisconnect()({})).not.toThrow();
  });
});

describe('buildGraphqlContext', () => {
  it('branches on a graphql-ws context (connectionParams) into a fake req', () => {
    const ctx = buildGraphqlContext({ connectionParams: { authorization: 'Bearer tok' } });
    expect(ctx.req.headers.authorization).toBe('Bearer tok');
  });

  it('produces an authorization header of undefined when the WS params carry none', () => {
    const ctx = buildGraphqlContext({ connectionParams: {} });
    expect(ctx.req.headers.authorization).toBeUndefined();
  });

  it('passes an Apollo HTTP context through unchanged', () => {
    const req = { headers: { authorization: 'Bearer http' }, user: { sub: 'u' } };
    const ctx = buildGraphqlContext({ req, res: {} });
    expect(ctx.req).toBe(req);
  });

  it('tolerates a missing/again-HTTP arg without throwing', () => {
    expect(buildGraphqlContext(undefined).req).toBeUndefined();
    expect(buildGraphqlContext({}).req).toBeUndefined();
  });

  it('the fake req shape is exactly what JwtAuthGuard scans for', () => {
    // JwtAuthGuard reads arg.req.headers.authorization and slices "Bearer ".
    const ctx = buildGraphqlContext({ connectionParams: { authorization: 'Bearer abc' } });
    const header: string = ctx.req.headers.authorization;
    expect(header.startsWith('Bearer ')).toBe(true);
    expect(header.slice(7)).toBe('abc');
  });
});

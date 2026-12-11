import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthedUser } from '../auth/guards/jwt-auth.guard';

const logger = new Logger('WsAuth');

/**
 * Pull a bearer token out of a graphql-ws `connectionParams` payload. Accepts
 * both `authorization: "Bearer <token>"` (the convention the HTTP path uses) and
 * a bare `authorization: "<token>"`, so a client is not forced to know which.
 */
export function extractBearerToken(connectionParams: unknown): string | undefined {
  if (!connectionParams || typeof connectionParams !== 'object') return undefined;
  const raw = (connectionParams as Record<string, unknown>).authorization;
  if (typeof raw !== 'string') return undefined;
  const token = raw.startsWith('Bearer ') ? raw.slice(7) : raw;
  return token.length > 0 ? token : undefined;
}

/**
 * The same value, normalized to the `Bearer <token>` header form the global
 * JwtAuthGuard expects, for re-exposing a WS connection's token as a fake
 * `req` (see {@link buildGraphqlContext}).
 */
export function extractBearerHeader(connectionParams: unknown): string | undefined {
  const token = extractBearerToken(connectionParams);
  return token ? `Bearer ${token}` : undefined;
}

/**
 * The slice of a graphql-ws connection `Context` the hooks below touch. The
 * real context also carries `connectionInitReceived`, `acknowledged` and
 * `subscriptions`; `extra` is the mutable `{ socket, request }` object the
 * ws adapter was given, and graphql-ws hands the *same* context object to
 * `onConnect` and `onDisconnect` — which is what lets a hook stash per-
 * connection state (V6-4's presence id) on `extra` between the two.
 *
 * `extra` is typed loosely on purpose: graphql-ws declares it as its generic
 * `E` (defaulting to `unknown`), and a stricter type here would make the
 * hooks non-assignable to its `ServerOptions` regardless of what runs in it.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface WsHookContext {
  connectionParams?: unknown;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  extra?: any;
}

/**
 * graphql-ws `onConnect` gate. Runs when the client sends `connection_init`;
 * verifying the JWT here rejects an unauthenticated socket *before* it is
 * acknowledged (`return false` → close 4403), rather than letting it connect and
 * only fail later on `Subscribe`. A valid token is accepted; the resolver-level
 * guards re-verify per operation, so this is the connection-level half of the
 * same check, not a second source of truth.
 *
 * `onAuthorized` (V6-4) runs after a successful verification with the
 * connection context and the caller's user id — the presence registry hooks
 * in here. It is best-effort like every other real-time side effect: a hook
 * that throws is logged and the connection is still accepted, because a
 * presence failure must never lock anyone out of the app.
 */
export function createWsOnConnect(
  jwtService: JwtService,
  onAuthorized?: (ctx: WsHookContext, userId: string) => void,
) {
  return async (ctx: WsHookContext): Promise<boolean> => {
    const token = extractBearerToken(ctx.connectionParams);
    if (!token) {
      logger.warn('WebSocket connection rejected: no bearer token in connectionParams');
      return false;
    }
    try {
      const payload = await jwtService.verifyAsync<AuthedUser>(token);
      if (onAuthorized) {
        // `sub` is the only identity claim the payload carries (auth.service
        // signs { sub, email, role }); the type guard keeps a malformed token
        // from reaching the hook.
        const userId = payload?.sub;
        if (typeof userId === 'string' && userId.length > 0) {
          try {
            onAuthorized(ctx, userId);
          } catch (err) {
            logger.warn(`WebSocket onConnect hook failed: ${(err as Error).message}`);
          }
        }
      }
      return true;
    } catch {
      logger.warn('WebSocket connection rejected: invalid or expired token');
      return false;
    }
  };
}

/**
 * graphql-ws `onDisconnect` hook (V6-4). Fires only for connections that were
 * acknowledged, after the client's subscriptions have completed gracefully —
 * the exact counterpart of a successful `onConnect`. Used to release presence
 * registrations; exceptions are logged and swallowed for the same
 * best-effort reason as `onAuthorized`.
 */
export function createWsOnDisconnect(
  onDisconnected?: (ctx: WsHookContext) => void,
): (ctx: WsHookContext) => void {
  return (ctx: WsHookContext): void => {
    if (!onDisconnected) return;
    try {
      onDisconnected(ctx);
    } catch (err) {
      logger.warn(`WebSocket onDisconnect hook failed: ${(err as Error).message}`);
    }
  };
}

/**
 * The GraphQL `context` factory, shared by the HTTP (Apollo Server) and
 * WebSocket (graphql-ws) transports — @nestjs/apollo hands the *same* function
 * to both. They call it with different first arguments:
 *
 *  - HTTP: Apollo's request context `{ req, res, … }`, where `req` is the
 *    Express request (carries `headers.authorization`).
 *  - WebSocket: graphql-ws's connection `Context`, which has `connectionParams`
 *    (and no `req`).
 *
 * For a WS operation we re-expose the connection's token as a minimal
 * `{ req: { headers: { authorization } } }` stand-in. That is the exact shape
 * the global JwtAuthGuard scans for (`arg.req.headers.authorization`), so the
 * existing auth + permission guards run on subscriptions unchanged and attach
 * `req.user` for the resolver — no subscription-specific guard logic needed.
 */
export function buildGraphqlContext(arg: unknown): { req: any } {
  if (arg && typeof arg === 'object' && 'connectionParams' in (arg as object)) {
    const header = extractBearerHeader((arg as { connectionParams?: unknown }).connectionParams);
    return { req: { headers: { authorization: header } } };
  }
  const httpArg = arg as { req?: any } | undefined;
  return { req: httpArg?.req };
}

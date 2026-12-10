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
 * graphql-ws `onConnect` gate. Runs when the client sends `connection_init`;
 * verifying the JWT here rejects an unauthenticated socket *before* it is
 * acknowledged (`return false` → close 4403), rather than letting it connect and
 * only fail later on `Subscribe`. A valid token is accepted; the resolver-level
 * guards re-verify per operation, so this is the connection-level half of the
 * same check, not a second source of truth.
 */
export function createWsOnConnect(jwtService: JwtService) {
  return async (ctx: { connectionParams?: unknown }): Promise<boolean> => {
    const token = extractBearerToken(ctx.connectionParams);
    if (!token) {
      logger.warn('WebSocket connection rejected: no bearer token in connectionParams');
      return false;
    }
    try {
      await jwtService.verifyAsync<AuthedUser>(token);
      return true;
    } catch {
      logger.warn('WebSocket connection rejected: invalid or expired token');
      return false;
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

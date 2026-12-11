import { randomUUID } from 'crypto';
import type { WsHookContext } from '../realtime/ws-auth';
import { PresenceService } from './presence.service';

/**
 * The presence half of the WebSocket connection hooks (TODO_V6 #V6-4).
 *
 * graphql-ws hands the *same* context object to `onConnect` and
 * `onDisconnect`, and `ctx.extra` is a mutable per-connection record — so a
 * connection id generated at connect time can be stashed there and read back
 * at disconnect, which is what makes ref-counting possible without the
 * registry ever seeing a socket.
 *
 * Liveness: graphql-ws's keep-alive pings every 12 s; every live peer answers
 * at the protocol level (browsers and ws clients do it automatically), so a
 * `pong` listener on the raw socket refreshes the registry timestamp. The
 * periodic sweep in {@link PresenceService} only ever finds connections whose
 * close was missed — a healthy one cannot go 45 s without answering a ping.
 */

/** Key the connection id is stashed under on `ctx.extra`. */
const CONN_ID_KEY = 'presenceConnId';

/** The slice of a `ws` socket the pong hook needs. */
interface PongCapableSocket {
  on(event: 'pong', listener: () => void): unknown;
}

export function createPresenceWsHooks(service: PresenceService): {
  onAuthorized: (ctx: WsHookContext, userId: string) => void;
  onDisconnected: (ctx: WsHookContext) => void;
} {
  return {
    onAuthorized(ctx: WsHookContext, userId: string): void {
      const connectionId = ensureConnectionId(ctx);
      service.registerConnection(connectionId, userId);
      const socket = ctx.extra?.socket as PongCapableSocket | undefined;
      // Best-effort liveness: a socket without event support simply relies on
      // the close path + sweep. The listener dies with the socket — no leak.
      socket?.on?.('pong', () => service.touchConnection(connectionId));
    },
    onDisconnected(ctx: WsHookContext): void {
      const connectionId = ctx.extra?.[CONN_ID_KEY];
      if (typeof connectionId === 'string') {
        service.releaseConnection(connectionId);
      }
    },
  };
}

/**
 * The connection id for this context, generated once. `onConnect` always runs
 * before the connection is acknowledged, so the id is in place before any
 * `onDisconnect` can look for it; a second call for the same connection (the
 * hook is idempotent by design) returns the stashed id.
 */
function ensureConnectionId(ctx: WsHookContext): string {
  if (!ctx.extra) ctx.extra = {};
  const stashed = ctx.extra[CONN_ID_KEY];
  if (typeof stashed === 'string') return stashed;
  const connectionId = randomUUID();
  ctx.extra[CONN_ID_KEY] = connectionId;
  return connectionId;
}
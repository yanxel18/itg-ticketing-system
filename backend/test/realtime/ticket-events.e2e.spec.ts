import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { GraphQLModule, Resolver, Query } from '@nestjs/graphql';
import { ApolloDriver } from '@nestjs/apollo';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { tmpdir } from 'os';
import { join } from 'path';
import WebSocket from 'ws';

import { TicketEventsResolver } from '../../src/realtime/ticket-events.resolver';
import { EventBus, InProcessEventBus, REALTIME_EVENTS } from '../../src/realtime/event-bus';
import { PermissionsService } from '../../src/permissions/permissions.service';
import { JwtAuthGuard } from '../../src/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../src/permissions/guards/permissions.guard';
import { buildGraphqlContext, createWsOnConnect } from '../../src/realtime/ws-auth';
import { PERMISSIONS } from '../../src/permissions/permission-keys';

/**
 * The V6-1 e2e: a real Nest application with the real `ticketEvents`
 * subscription resolver, the real global guards, a real JwtService and the
 * real graphql-ws server the Apollo driver starts. A `ws` client speaks the
 * graphql-ws protocol over a live socket. This pins the two acceptance
 * criteria that unit tests cannot: an authenticated handshake delivers only
 * the events the caller is allowed to see, and an unauthenticated handshake is
 * rejected at the connection gate.
 *
 * Only PermissionsService is mocked — it is the seam that decides role
 * permissions; everything else is the production code path.
 */

const TEST_SECRET = 'e2e-realtime-secret-please-do-not-use-in-prod-0123456789';
const SUBSCRIPTION = 'subscription { ticketEvents { type ticketId ticketNumber } }';

// What each test user is effective-permitted for. REQUESTER holds ticket.read
// (so the guard passes) but neither ticket.assign nor comment.readInternal.
const USER_PERMS: Record<string, string[]> = {
  'req-1': [PERMISSIONS.TICKET_READ],
  'agent-1': [PERMISSIONS.TICKET_READ, PERMISSIONS.TICKET_ASSIGN, PERMISSIONS.COMMENT_READ_INTERNAL],
};

const jwt = new JwtService({ secret: TEST_SECRET });
function tokenFor(sub: string): string {
  return jwt.sign({ sub, email: `${sub}@example.com`, role: sub.startsWith('req') ? 'REQUESTER' : 'AGENT' });
}

/** GraphQL schema validation requires a Query root; this e2e only exercises subscriptions. */
@Resolver()
class E2ePingResolver {
  @Query(() => String)
  ping(): string {
    return 'pong';
  }
}

/** A minimal graphql-ws client over a raw socket. */
class GqlWsClient {
  private ws!: WebSocket;
  private messages: any[] = [];
  private waiters: { pred: (m: any) => boolean; resolve: (m: any) => void; timer: any }[] = [];
  private closeWaiters: ((code: number | undefined) => void)[] = [];
  closed = false;
  private closeCodeValue: number | undefined;

  connect(port: number, connectionParams?: Record<string, unknown>): Promise<void> {
    return new Promise((resolve, reject) => {
      // The graphql-ws server rejects any socket that does not negotiate the
      // `graphql-transport-ws` subprotocol (close 4406) before onConnect runs.
      this.ws = new WebSocket(`ws://127.0.0.1:${port}/graphql`, 'graphql-transport-ws');
      const timer = setTimeout(() => reject(new Error('timeout waiting for ws open')), 4000);
      this.ws.on('open', () => {
        clearTimeout(timer);
        this.ws.send(JSON.stringify({ type: 'connection_init', payload: connectionParams }));
        resolve();
      });
      this.ws.on('message', (data) => {
        let msg: any;
        try {
          msg = JSON.parse(data.toString());
        } catch {
          return;
        }
        this.messages.push(msg);
        for (let i = this.waiters.length - 1; i >= 0; i--) {
          if (this.waiters[i].pred(msg)) {
            const w = this.waiters.splice(i, 1)[0];
            clearTimeout(w.timer);
            w.resolve(msg);
          }
        }
      });
      this.ws.on('close', (code) => {
        clearTimeout(timer);
        this.closed = true;
        this.closeCodeValue = code;
        this.closeWaiters.splice(0).forEach((w) => w(code));
        resolve(); // never hang a rejection test on a pre-open close
      });
      this.ws.on('error', () => undefined); // swallow; close carries the outcome
    });
  }

  /** Resolves with the first message matching pred, or rejects on timeout. */
  waitFor(pred: (m: any) => boolean, timeoutMs = 4000, label = 'message'): Promise<any> {
    const existing = this.messages.find(pred);
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${label}`)), timeoutMs);
      this.waiters.push({ pred, resolve, timer });
    });
  }

  /** Resolves once the socket closes (immediately if already closed). */
  waitClosed(timeoutMs = 4000): Promise<number | undefined> {
    if (this.closed) return Promise.resolve(this.closeCodeValue);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout waiting for ws close')), timeoutMs);
      this.closeWaiters.push((code) => {
        clearTimeout(timer);
        resolve(code);
      });
    });
  }

  isAcked(): boolean {
    return this.messages.some((m) => m.type === 'connection_ack');
  }
  closeCode(): number | undefined {
    return this.closeCodeValue;
  }
  nextEvents(): any[] {
    return this.messages.filter((m) => m.type === 'next').map((m) => m.payload.data.ticketEvents);
  }
  sendStart(id = '1'): void {
    // The graphql-transport-ws protocol calls the operation message "subscribe"
    // (the older subscriptions-transport-ws called it "start").
    this.ws.send(JSON.stringify({ id, type: 'subscribe', payload: { query: SUBSCRIPTION } }));
  }
  close(): void {
    try {
      this.ws?.close();
    } catch {
      /* already closed */
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('ticketEvents (e2e)', () => {
  let app: INestApplication;
  let port: number;
  let bus: EventBus;
  const openClients: GqlWsClient[] = [];

  beforeAll(async () => {
    const permissions = {
      getEffectivePermissions: vi.fn(async (userId: string) => USER_PERMS[userId] ?? []),
      hasPermission: vi.fn(async (userId: string, perm: string) =>
        (USER_PERMS[userId] ?? []).includes(perm),
      ),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({ secret: TEST_SECRET }),
        GraphQLModule.forRoot({
          driver: ApolloDriver,
          autoSchemaFile: join(tmpdir(), 'itsm-realtime-e2e-schema.gql'),
          context: buildGraphqlContext,
          subscriptions: {
            'graphql-ws': { onConnect: createWsOnConnect(new JwtService({ secret: TEST_SECRET })) },
          },
        }),
      ],
      providers: [
        E2ePingResolver,
        TicketEventsResolver,
        { provide: EventBus, useClass: InProcessEventBus },
        { provide: PermissionsService, useValue: permissions },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    bus = app.get(EventBus);
    await app.listen(0);
    port = (app.getHttpServer().address() as any).port;
  }, 30000);

  afterAll(async () => {
    openClients.forEach((c) => c.close());
    await app?.close();
  });

  function track(client: GqlWsClient): GqlWsClient {
    openClients.push(client);
    return client;
  }

  it('rejects an unauthenticated handshake (no token)', async () => {
    const client = track(new GqlWsClient());
    await client.connect(port); // no connectionParams → no authorization
    // The gate must close the socket without ever acking the connection.
    await client.waitClosed(4000);
    expect(client.isAcked()).toBe(false);
    expect(client.closeCode()).toBe(4403);
  });

  it('rejects a handshake with an invalid token', async () => {
    const client = track(new GqlWsClient());
    await client.connect(port, { authorization: 'Bearer not.a.real.token' });
    await client.waitClosed(4000);
    expect(client.isAcked()).toBe(false);
    expect(client.closeCode()).toBe(4403);
  });

  it('accepts a valid handshake (ack received)', async () => {
    const client = track(new GqlWsClient());
    await client.connect(port, { authorization: `Bearer ${tokenFor('req-1')}` });
    await client.waitFor((m) => m.type === 'connection_ack', 4000, 'connection_ack');
    expect(client.isAcked()).toBe(true);
    client.close();
  });

  it('a requester receives only events for tickets they filed, never internal or others', async () => {
    const client = track(new GqlWsClient());
    await client.connect(port, { authorization: `Bearer ${tokenFor('req-1')}` });
    await client.waitFor((m) => m.type === 'connection_ack', 4000, 'connection_ack');
    client.sendStart();
    await sleep(300); // let the async subscribe resolve and attach to the bus

    bus.publish(
      { type: REALTIME_EVENTS.TICKET_UPDATED, ticketId: 'mine', ticketNumber: 'INC-1', requesterId: 'req-1' },
      'ticket',
    );
    bus.publish(
      { type: REALTIME_EVENTS.TICKET_UPDATED, ticketId: 'theirs', ticketNumber: 'INC-2', requesterId: 'other' },
      'ticket',
    );
    bus.publish(
      {
        type: REALTIME_EVENTS.COMMENT_ADDED,
        ticketId: 'mine',
        ticketNumber: 'INC-1',
        requesterId: 'req-1',
        isInternal: true,
      },
      'ticket',
    );

    await client.waitFor((m) => m.type === 'next', 4000, 'next');
    await sleep(300); // give any (wrongly) delivered event a chance to arrive

    const events = client.nextEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({ type: REALTIME_EVENTS.TICKET_UPDATED, ticketId: 'mine', ticketNumber: 'INC-1' });
    client.close();
  });

  it('an agent receives every ticket event, internal included', async () => {
    const client = track(new GqlWsClient());
    await client.connect(port, { authorization: `Bearer ${tokenFor('agent-1')}` });
    await client.waitFor((m) => m.type === 'connection_ack', 4000, 'connection_ack');
    client.sendStart();
    await sleep(300);

    bus.publish(
      {
        type: REALTIME_EVENTS.COMMENT_ADDED,
        ticketId: 'unrelated',
        ticketNumber: 'INC-9',
        requesterId: 'req-1',
        isInternal: true,
      },
      'ticket',
    );

    await client.waitFor((m) => m.type === 'next', 4000, 'next');
    const events = client.nextEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({
      type: REALTIME_EVENTS.COMMENT_ADDED,
      ticketId: 'unrelated',
      ticketNumber: 'INC-9',
    });
    client.close();
  });
});

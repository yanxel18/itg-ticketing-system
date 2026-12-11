import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver } from '@nestjs/apollo';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { tmpdir } from 'os';
import { join } from 'path';
import WebSocket from 'ws';

import { PresenceResolver } from '../../src/presence/presence.resolver';
import { PresenceRegistry } from '../../src/presence/presence-registry';
import { PresenceService } from '../../src/presence/presence.service';
import { createPresenceWsHooks } from '../../src/presence/presence.ws-hooks';
import { EventBus, InProcessEventBus } from '../../src/realtime/event-bus';
import { PermissionsService } from '../../src/permissions/permissions.service';
import { JwtAuthGuard } from '../../src/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../src/permissions/guards/permissions.guard';
import {
  buildGraphqlContext,
  createWsOnConnect,
  createWsOnDisconnect,
} from '../../src/realtime/ws-auth';

/**
 * The V6-4 e2e: a real Nest application with the real presence resolver, the
 * real global guards, a real JwtService, the real graphql-ws server the Apollo
 * driver starts — and the *same* hook wiring `AppModule` uses
 * (`createWsOnConnect` + `createWsOnDisconnect` around `createPresenceWsHooks`).
 * A `ws` client speaks the graphql-ws protocol over live sockets.
 *
 * This pins the ticket's acceptance criteria that unit tests cannot:
 *  - two signed-in clients see each other come online within seconds
 *    (and `usersOnline` answers the same truth over the same socket);
 *  - a closed connection goes offline — and a second tab of the same user
 *    neither re-announces online nor delays offline (one transition per user,
 *    never per connection);
 *  - an unauthenticated socket is closed 4403 before the ack and leaks no
 *    presence.
 *
 * The *heartbeat* variant of "goes offline" — a peer that stops answering
 * pings entirely — takes ~24 s by protocol design (graphql-ws pings every
 * 12 s and terminates a silent socket) and is pinned at the unit level
 * instead: the registry sweep tests inject the clock, and the sweep window
 * (45 s) is documented as the backstop. Here `terminate()` covers the
 * abrupt-close variant, which still fires `onDisconnect` promptly.
 *
 * Only PermissionsService is mocked (presence carries no permission gate —
 * the global JWT guard is the only one); everything else is production code.
 */

const TEST_SECRET = 'e2e-presence-secret-please-do-not-use-in-prod-0123456789';
const PRESENCE_SUBSCRIPTION = 'subscription { presenceEvents { userId online at } }';

const jwt = new JwtService({ secret: TEST_SECRET });
function tokenFor(sub: string): string {
  return jwt.sign({ sub, email: `${sub}@example.com`, role: 'ADMIN' });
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
  /** The operation message type is "subscribe" for queries AND subscriptions. */
  sendOperation(id: string, query: string): void {
    this.ws.send(JSON.stringify({ id, type: 'subscribe', payload: { query } }));
  }
  /** Presence transition payloads received so far, in arrival order. */
  nextPresence(): any[] {
    return this.messages
      .filter((m) => m.type === 'next' && m.payload?.data?.presenceEvents)
      .map((m) => m.payload.data.presenceEvents);
  }
  /** Waits for a presence transition matching pred; resolves with the payload. */
  waitForPresence(
    pred: (e: any) => boolean,
    timeoutMs = 4000,
    label = 'presence event',
  ): Promise<any> {
    return this.waitFor((m) => m.type === 'next' && m.payload?.data?.presenceEvents && pred(m.payload.data.presenceEvents), timeoutMs, label);
  }
  close(): void {
    try {
      this.ws?.close();
    } catch {
      /* already closed */
    }
  }
  /** TCP-level kill without a graceful client close — the "dead tab" variant. */
  terminate(): void {
    try {
      this.ws?.terminate();
    } catch {
      /* already gone */
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Polls pred until true or the timeout elapses (no vi.waitFor dependency). */
async function waitUntil(pred: () => boolean, timeoutMs = 5000, label = 'condition'): Promise<void> {
  const start = Date.now();
  while (!pred()) {
    if (Date.now() - start > timeoutMs) throw new Error(`timeout waiting for ${label}`);
    await sleep(100);
  }
}

describe('presence (e2e)', () => {
  let app: INestApplication;
  let port: number;
  let registry: PresenceRegistry;
  const openClients: GqlWsClient[] = [];

  beforeAll(async () => {
    // Build the production instances up front so the test can reach the
    // registry for assertions and the hooks can close over the service —
    // exactly the wiring AppModule performs through DI.
    registry = new PresenceRegistry();
    const bus = new InProcessEventBus();
    const presenceService = new PresenceService(registry, bus);
    const hooks = createPresenceWsHooks(presenceService);
    const permissions = {
      getEffectivePermissions: vi.fn(async () => []),
      hasPermission: vi.fn(async () => false),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({ secret: TEST_SECRET }),
        GraphQLModule.forRoot({
          driver: ApolloDriver,
          autoSchemaFile: join(tmpdir(), 'itsm-presence-e2e-schema.gql'),
          context: buildGraphqlContext,
          subscriptions: {
            'graphql-ws': {
              onConnect: createWsOnConnect(new JwtService({ secret: TEST_SECRET }), hooks.onAuthorized),
              onDisconnect: createWsOnDisconnect(hooks.onDisconnected),
            },
          },
        }),
      ],
      providers: [
        PresenceResolver,
        { provide: PresenceRegistry, useValue: registry },
        { provide: PresenceService, useValue: presenceService },
        { provide: EventBus, useValue: bus },
        { provide: PermissionsService, useValue: permissions },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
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

  /** A signed-in client subscribed to the presence stream. */
  async function connectWatcher(id: string): Promise<GqlWsClient> {
    const client = track(new GqlWsClient());
    await client.connect(port, { authorization: `Bearer ${tokenFor(id)}` });
    await client.waitFor((m) => m.type === 'connection_ack', 4000, 'connection_ack');
    client.sendOperation('sub-1', PRESENCE_SUBSCRIPTION);
    await sleep(300); // let the async subscribe resolve and attach to the bus
    return client;
  }

  /** A signed-in client that only connects (no subscription). */
  async function connectUser(id: string): Promise<GqlWsClient> {
    const client = track(new GqlWsClient());
    await client.connect(port, { authorization: `Bearer ${tokenFor(id)}` });
    await client.waitFor((m) => m.type === 'connection_ack', 4000, 'connection_ack');
    return client;
  }

  it('rejects an unauthenticated handshake (4403, never acked) and leaks no presence', async () => {
    const watcher = await connectWatcher('watch-unauth');
    const anon = track(new GqlWsClient());
    await anon.connect(port); // no connectionParams → no authorization
    await anon.waitClosed(4000);
    expect(anon.isAcked()).toBe(false);
    expect(anon.closeCode()).toBe(4403);
    // The rejected socket must never have reached the presence registry.
    await sleep(400);
    expect(watcher.nextPresence()).toHaveLength(0);
    expect(registry.onlineUserIds()).toEqual(['watch-unauth']);
    watcher.close();
  }, 15000);

  it('two signed-in users see each other come online, and usersOnline answers the same truth', async () => {
    const watcher = await connectWatcher('watch-pair');
    const userA = await connectUser('pair-a');

    // A's arrival reaches the watcher as an online transition.
    const onlineA = await watcher.waitForPresence(
      (e) => e.userId === 'pair-a' && e.online === true,
      4000,
      'pair-a online event',
    );
    expect(Number.isNaN(Date.parse(onlineA.payload.data.presenceEvents.at))).toBe(false);

    // The query answers the same truth over the same socket.
    watcher.sendOperation('q1', 'query { usersOnline }');
    const q = await watcher.waitFor((m) => m.type === 'next' && m.id === 'q1', 4000, 'usersOnline');
    expect(q.payload.data.usersOnline).toContain('pair-a');
    expect(q.payload.data.usersOnline).toContain('watch-pair');

    const userB = await connectUser('pair-b');
    const onlineB = await watcher.waitForPresence(
      (e) => e.userId === 'pair-b' && e.online === true,
      4000,
      'pair-b online event',
    );
    expect(onlineB.payload.data.presenceEvents.online).toBe(true);

    watcher.close();
    userA.close();
    userB.close();
  }, 20000);

  it('one transition per user: a second tab neither re-announces online nor delays offline', async () => {
    const watcher = await connectWatcher('watch-refcount');
    const tab1 = await connectUser('multi-1');
    await watcher.waitForPresence(
      (e) => e.userId === 'multi-1' && e.online === true,
      4000,
      'multi-1 online',
    );

    // Second tab, same user: ref-counted — no second online event.
    const tab2 = await connectUser('multi-1');
    await sleep(500);
    expect(
      watcher.nextPresence().filter((e) => e.userId === 'multi-1' && e.online === true),
    ).toHaveLength(1);

    // Closing the first tab: the user is still online via tab2 — no offline event.
    tab1.close();
    await sleep(500);
    expect(
      watcher.nextPresence().filter((e) => e.userId === 'multi-1' && e.online === false),
    ).toHaveLength(0);

    // Closing the last tab: the user goes offline exactly once.
    tab2.close();
    await watcher.waitForPresence(
      (e) => e.userId === 'multi-1' && e.online === false,
      4000,
      'multi-1 offline',
    );
    await sleep(300);
    expect(
      watcher.nextPresence().filter((e) => e.userId === 'multi-1' && e.online === false),
    ).toHaveLength(1);

    watcher.close();
  }, 25000);

  it('an abruptly terminated connection (dead tab) still releases presence', async () => {
    const watcher = await connectWatcher('watch-dead');
    const doomed = await connectUser('dead-1');
    await watcher.waitForPresence((e) => e.userId === 'dead-1' && e.online === true, 4000, 'dead-1 online');

    // TCP-level kill: no graceful client close. The server's socket close still
    // reaches onDisconnect, so the departure is announced without waiting for
    // the keep-alive window.
    doomed.terminate();
    await watcher.waitForPresence(
      (e) => e.userId === 'dead-1' && e.online === false,
      6000,
      'dead-1 offline after terminate',
    );
    await waitUntil(() => !registry.isOnline('dead-1'), 3000, 'registry release');

    watcher.close();
  }, 20000);

  it('the registry drains once every client has closed', async () => {
    // Every earlier test closed its clients; onDisconnect is prompt on close,
    // so the registry must end up empty (no leaked connections across tests).
    await waitUntil(() => registry.connectionCount() === 0, 5000, 'registry drain');
  }, 10000);
});
/**
 * TODO_V6 #V6-2 — the real-time transport (`src/api/realtime.ts`).
 *
 * `graphql-ws` is mocked here so the spec exercises *our* wiring (URL
 * derivation, per-connect auth, retry classification, sink plumbing,
 * idempotent dispose) without a socket. The subscription document is
 * parsed with the real `graphql` parser to pin the wire contract against
 * the backend's `GqlTicketEvent`.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  parse,
  type OperationDefinitionNode,
  type FieldNode,
} from 'graphql';
import { createClient, type Client } from 'graphql-ws';

vi.mock('graphql-ws', () => ({
  createClient: vi.fn(),
}));
vi.mock('../../src/config/env', () => ({
  APP_TITLE: 'Test ITSM',
  APP_SUBTITLE: 'Test',
  API_URL: '/graphql',
  DEFAULT_LOGIN_USERNAME: 'ad0000001',
}));
vi.mock('../../src/api/client', async () => {
  const { vi } = await import('vitest');
  let token: string | null = null;
  return {
    getToken: vi.fn(() => token),
    setToken: vi.fn((t: string | null) => {
      token = t;
    }),
    apolloClient: {},
  };
});

import {
  toWsUrl,
  startTicketEventsStream,
  TICKET_EVENTS_SUBSCRIPTION,
  startUserEventsStream,
  USER_EVENTS_SUBSCRIPTION,
  startPresenceEventsStream,
  PRESENCE_EVENTS_SUBSCRIPTION,
} from '../../src/api/realtime';

const mockedCreateClient = vi.mocked(createClient);

/** The fake client handed back by the mocked `createClient`. */
type FakeClient = {
  subscribe: ReturnType<typeof vi.fn>;
  dispose: ReturnType<typeof vi.fn>;
};

type FakeSink = {
  next: (result: unknown) => void;
  error: (err: unknown) => void;
  complete: () => void;
};

let client: FakeClient;
let unsubscribe: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  unsubscribe = vi.fn();
  client = {
    subscribe: vi.fn(() => unsubscribe),
    dispose: vi.fn(),
  };
  mockedCreateClient.mockReturnValue(client as unknown as Client);
});

describe('TICKET_EVENTS_SUBSCRIPTION', () => {
  it('declares the TicketEvents subscription with exactly the V6-1 payload fields', () => {
    const doc = parse(TICKET_EVENTS_SUBSCRIPTION);
    expect(doc.definitions).toHaveLength(1);
    const op = doc.definitions[0] as OperationDefinitionNode;
    expect(op.operation).toBe('subscription');
    expect(op.name?.value).toBe('TicketEvents');
    const root = op.selectionSet.selections[0] as FieldNode;
    expect(root.name.value).toBe('ticketEvents');
    const fields = (root.selectionSet?.selections ?? []).map(
      (s) => (s as FieldNode).name.value,
    );
    expect(fields).toEqual(['type', 'ticketId', 'ticketNumber']);
  });
});

describe('toWsUrl', () => {
  it('maps http to ws and https to wss', () => {
    expect(toWsUrl('http://localhost:4000/graphql')).toBe('ws://localhost:4000/graphql');
    expect(toWsUrl('https://desk.example.com/ticket-api/graphql')).toBe(
      'wss://desk.example.com/ticket-api/graphql',
    );
  });

  it('is case-insensitive about the scheme', () => {
    expect(toWsUrl('HTTPS://x.test/g')).toBe('wss://x.test/g');
  });

  it('resolves a relative URL against the page origin without doubling the slash', () => {
    const expectedProto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    expect(toWsUrl('/graphql')).toBe(`${expectedProto}//${location.host}/graphql`);
    expect(toWsUrl('/ticketing-api/v1/graphql')).toBe(
      `${expectedProto}//${location.host}/ticketing-api/v1/graphql`,
    );
  });

  it('trims surrounding whitespace', () => {
    expect(toWsUrl('  http://h:1/g  ')).toBe('ws://h:1/g');
  });
});

describe('startTicketEventsStream', () => {
  it('derives the WS URL from the API URL and authenticates every connect', async () => {
    const { setToken } = await import('../../src/api/client');
    setToken('tok-123');
    startTicketEventsStream(vi.fn());

    const options = mockedCreateClient.mock.calls[0][0];
    expect(options.url).toBe(`ws://${location.host}/graphql`);

    // connectionParams is re-invoked per (re)connect, so the freshest token
    // is always sent — and no token means no authorization payload.
    expect(typeof options.connectionParams).toBe('function');
    const params = (options.connectionParams as unknown as () => Record<string, unknown>)();
    expect(params).toEqual({ authorization: 'Bearer tok-123' });
    setToken(null);
    const paramsWithoutToken = (
      options.connectionParams as unknown as () => Record<string, unknown>
    )();
    expect(paramsWithoutToken).toEqual({});
  });

  it('classifies auth rejections as non-retryable and transport failures as retryable', () => {
    startTicketEventsStream(vi.fn());
    const shouldRetry = mockedCreateClient.mock.calls[0][0].shouldRetry as unknown as (
      e: unknown,
    ) => boolean;
    // Retrying cannot change the token the app holds.
    expect(shouldRetry({ code: 4401, reason: 'Unauthenticated' })).toBe(false);
    expect(shouldRetry({ code: 4403, reason: 'Forbidden' })).toBe(false);
    // Everything else is worth another attempt.
    expect(shouldRetry({ code: 1006 })).toBe(true); // abnormal closure
    expect(shouldRetry({ code: 4499, reason: 'Terminated' })).toBe(true);
    expect(shouldRetry(new Error('socket hang up'))).toBe(true);
    expect(shouldRetry(null)).toBe(true);
  });

  it('subscribes with the TicketEvents operation and forwards well-formed events', () => {
    const onEvent = vi.fn();
    startTicketEventsStream(onEvent);

    const [payload, sink] = client.subscribe.mock.calls[0] as unknown as [
      { query: string; operationName?: string },
      FakeSink,
    ];
    expect(payload.operationName).toBe('TicketEvents');
    expect(payload.query).toBe(TICKET_EVENTS_SUBSCRIPTION);

    sink.next({
      data: {
        ticketEvents: { type: 'ticket.updated', ticketId: 'uuid-1', ticketNumber: 'INC-1' },
      },
    });
    expect(onEvent).toHaveBeenCalledWith({
      type: 'ticket.updated',
      ticketId: 'uuid-1',
      ticketNumber: 'INC-1',
    });
  });

  it('drops malformed payloads instead of crashing the stream', () => {
    const onEvent = vi.fn();
    startTicketEventsStream(onEvent);
    const [, sink] = client.subscribe.mock.calls[0] as unknown as [unknown, FakeSink];

    sink.next({ data: { ticketEvents: null } });
    sink.next({ data: {} });
    sink.next(undefined);
    sink.next({ data: { ticketEvents: { type: 'ticket.updated', ticketId: 42 } } });
    expect(onEvent).not.toHaveBeenCalled();

    // A subscription-level error or completion must not throw into graphql-ws.
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    sink.error(new Error('stream error'));
    sink.complete();
    expect(onEvent).not.toHaveBeenCalled();
    debug.mockRestore();
  });

  it('logs transport errors to the debug console instead of surfacing them', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    startTicketEventsStream(vi.fn());
    const onError = mockedCreateClient.mock.calls[0][0].on?.error as
      | ((err: unknown) => void)
      | undefined;
    expect(typeof onError).toBe('function');
    onError?.(new Error('boom'));
    expect(debug).toHaveBeenCalled();
    debug.mockRestore();
  });

  it('returns an idempotent dispose that ends the subscription and the client', () => {
    const dispose = startTicketEventsStream(vi.fn());
    dispose();
    dispose();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(client.dispose).toHaveBeenCalledOnce();
  });
});

// ---- Notification stream (TODO_V6 #V6-3) ----

describe('USER_EVENTS_SUBSCRIPTION', () => {
  it('declares the UserEvents subscription with exactly the V6-3 snapshot fields', () => {
    const doc = parse(USER_EVENTS_SUBSCRIPTION);
    expect(doc.definitions).toHaveLength(1);
    const op = doc.definitions[0] as OperationDefinitionNode;
    expect(op.operation).toBe('subscription');
    expect(op.name?.value).toBe('UserEvents');
    const root = op.selectionSet.selections[0] as FieldNode;
    expect(root.name.value).toBe('userEvents');
    const notification = root.selectionSet?.selections[0] as FieldNode;
    expect(notification.name.value).toBe('notification');
    // The full snapshot — the bell renders it directly, no refetch. Any
    // field added to the backend type but not here renders as undefined.
    const fields = (notification.selectionSet?.selections ?? []).map(
      (s) => (s as FieldNode).name.value,
    );
    expect(fields).toEqual([
      'id',
      'type',
      'ticketId',
      'ticketNumber',
      'subject',
      'actorName',
      'detail',
      'read',
      'createdAt',
    ]);
  });
});

describe('startUserEventsStream', () => {
  it('subscribes with the UserEvents operation and forwards notification snapshots', () => {
    const onNotification = vi.fn();
    startUserEventsStream(onNotification);

    const [payload, sink] = client.subscribe.mock.calls[0] as unknown as [
      { query: string; operationName?: string },
      FakeSink,
    ];
    expect(payload.operationName).toBe('UserEvents');
    expect(payload.query).toBe(USER_EVENTS_SUBSCRIPTION);

    const snapshot = {
      id: 'n1',
      type: 'TICKET_ASSIGNED',
      ticketId: 'uuid-1',
      ticketNumber: 'INC-1',
      subject: 'Printer offline',
      actorName: 'System Admin',
      detail: null,
      read: false,
      createdAt: '2026-12-10T00:00:00.000Z',
    };
    sink.next({ data: { userEvents: { notification: snapshot } } });
    expect(onNotification).toHaveBeenCalledWith(snapshot);
  });

  it('drops malformed payloads instead of crashing the stream', () => {
    const onNotification = vi.fn();
    startUserEventsStream(onNotification);
    const [, sink] = client.subscribe.mock.calls[0] as unknown as [unknown, FakeSink];

    sink.next({ data: { userEvents: null } });
    sink.next({ data: { userEvents: {} } });
    sink.next({ data: { userEvents: { notification: null } } });
    sink.next(undefined);
    sink.next({ data: { userEvents: { notification: { id: 42 } } } });
    expect(onNotification).not.toHaveBeenCalled();

    // A subscription-level error or completion must not throw into graphql-ws.
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    sink.error(new Error('stream error'));
    sink.complete();
    expect(onNotification).not.toHaveBeenCalled();
    debug.mockRestore();
  });

  it('authenticates every connect and classifies auth rejections like the ticket stream', () => {
    startUserEventsStream(vi.fn());
    const options = mockedCreateClient.mock.calls[0][0];
    expect(options.url).toBe(`ws://${location.host}/graphql`);

    const shouldRetry = options.shouldRetry as unknown as (e: unknown) => boolean;
    expect(shouldRetry({ code: 4401 })).toBe(false);
    expect(shouldRetry({ code: 4403 })).toBe(false);
    expect(shouldRetry({ code: 1006 })).toBe(true);
  });

  it('returns an idempotent dispose that ends the subscription and the client', () => {
    const dispose = startUserEventsStream(vi.fn());
    dispose();
    dispose();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(client.dispose).toHaveBeenCalledOnce();
  });
});

// ---- Presence stream (TODO_V6 #V6-4) ----

describe('PRESENCE_EVENTS_SUBSCRIPTION', () => {
  it('declares the PresenceEvents subscription with exactly the V6-4 transition fields', () => {
    const doc = parse(PRESENCE_EVENTS_SUBSCRIPTION);
    expect(doc.definitions).toHaveLength(1);
    const op = doc.definitions[0] as OperationDefinitionNode;
    expect(op.operation).toBe('subscription');
    expect(op.name?.value).toBe('PresenceEvents');
    const root = op.selectionSet.selections[0] as FieldNode;
    expect(root.name.value).toBe('presenceEvents');
    const fields = (root.selectionSet?.selections ?? []).map(
      (s) => (s as FieldNode).name.value,
    );
    expect(fields).toEqual(['userId', 'online', 'at']);
  });
});

describe('startPresenceEventsStream', () => {
  it('subscribes with the PresenceEvents operation and forwards transitions', () => {
    const onEvent = vi.fn();
    startPresenceEventsStream(onEvent);

    const [payload, sink] = client.subscribe.mock.calls[0] as unknown as [
      { query: string; operationName?: string },
      FakeSink,
    ];
    expect(payload.operationName).toBe('PresenceEvents');
    expect(payload.query).toBe(PRESENCE_EVENTS_SUBSCRIPTION);

    const transition = {
      userId: 'u-1',
      online: true,
      at: '2026-12-11T00:00:00.000Z',
    };
    sink.next({ data: { presenceEvents: transition } });
    expect(onEvent).toHaveBeenCalledWith(transition);
  });

  it('drops malformed payloads instead of crashing the stream', () => {
    const onEvent = vi.fn();
    startPresenceEventsStream(onEvent);
    const [, sink] = client.subscribe.mock.calls[0] as unknown as [unknown, FakeSink];

    sink.next({ data: { presenceEvents: null } });
    sink.next({ data: { presenceEvents: {} } });
    sink.next(undefined);
    // userId must be a string and online a boolean — anything else is dropped.
    sink.next({ data: { presenceEvents: { userId: 42, online: true, at: 'x' } } });
    sink.next({ data: { presenceEvents: { userId: 'u-1', online: 'yes', at: 'x' } } });
    expect(onEvent).not.toHaveBeenCalled();

    // A subscription-level error or completion must not throw into graphql-ws.
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    sink.error(new Error('stream error'));
    sink.complete();
    expect(onEvent).not.toHaveBeenCalled();
    debug.mockRestore();
  });

  it('authenticates every connect and classifies auth rejections like the other streams', () => {
    startPresenceEventsStream(vi.fn());
    const options = mockedCreateClient.mock.calls[0][0];
    expect(options.url).toBe(`ws://${location.host}/graphql`);

    const shouldRetry = options.shouldRetry as unknown as (e: unknown) => boolean;
    expect(shouldRetry({ code: 4401 })).toBe(false);
    expect(shouldRetry({ code: 4403 })).toBe(false);
    expect(shouldRetry({ code: 1006 })).toBe(true);
  });

  it('returns an idempotent dispose that ends the subscription and the client', () => {
    const dispose = startPresenceEventsStream(vi.fn());
    dispose();
    dispose();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(client.dispose).toHaveBeenCalledOnce();
  });
});

// ---- Reconnect policy (TODO_V6 #V6-5) ----

describe('reconnect policy (V6-5)', () => {
  /** The `on` handler map captured from a `createClient` call. */
  function clientHandlers(callIndex = 0) {
    const options = mockedCreateClient.mock.calls[callIndex][0];
    return options.on as {
      error: (err: unknown) => void;
      closed: (event: unknown) => void;
      connected: (socket: unknown, payload: unknown, wasRetry: boolean) => void;
    };
  }

  function debugLinesContaining(spy: ReturnType<typeof vi.spyOn>, text: string): unknown[][] {
    return spy.mock.calls.filter((call) => String(call[0]).includes(text));
  }

  it('tunes the library defaults: infinite attempts, backoff capped at 30 s', async () => {
    vi.useFakeTimers();
    try {
      startTicketEventsStream(vi.fn());
      const options = mockedCreateClient.mock.calls[0][0];
      // The library default (5 attempts) ends the stream for good after an
      // ~80 s outage; an all-day tab must survive rolling deploys instead.
      expect(options.retryAttempts).toBe(Number.POSITIVE_INFINITY);

      const retryWait = options.retryWait as (retries: number) => Promise<void>;
      // The library's shape (2^retries seconds + 300–3300 ms jitter), capped:
      // a deep retry sequence must wait ~30 s, NOT 2^50 seconds — the cap is
      // what keeps a long outage at a steady ~31.5 s probe. Without it this
      // assertion cannot settle within the advanced window.
      let settled = false;
      void retryWait(50).then(() => {
        settled = true;
      });
      await vi.advanceTimersByTimeAsync(33_500);
      for (let i = 0; i < 5; i++) await Promise.resolve();
      expect(settled).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('logs one line per failure episode, re-armed on each successful connect', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    startTicketEventsStream(vi.fn());
    const handlers = clientHandlers();
    // Every backoff attempt fires the error (and the abnormal close) — only
    // the first may print: no reconnect spam in the console during an outage.
    handlers.error(new Error('boom'));
    handlers.error(new Error('boom'));
    handlers.closed({ wasClean: false, code: 1006 });
    expect(debugLinesContaining(debug, 'stream error')).toHaveLength(1);
    expect(debugLinesContaining(debug, 'connection lost')).toHaveLength(0);
    // A successful (re)connect re-arms the episode.
    handlers.connected({}, {}, false);
    handlers.error(new Error('boom again'));
    handlers.closed({ wasClean: false, code: 1006 });
    expect(debugLinesContaining(debug, 'stream error')).toHaveLength(2);
    expect(debugLinesContaining(debug, 'connection lost')).toHaveLength(0);
    debug.mockRestore();
  });

  it('never logs a clean close — that is the dispose path', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    startTicketEventsStream(vi.fn());
    const handlers = clientHandlers();
    handlers.closed({ wasClean: true, code: 1000 });
    handlers.closed({ wasClean: true });
    expect(debug).not.toHaveBeenCalled();
    debug.mockRestore();
  });

  it('signals reconnections to the hook, but never the first connect', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    const onReconnected = vi.fn();
    startTicketEventsStream(vi.fn(), onReconnected);
    const handlers = clientHandlers();
    // First connect: no signal, no "reconnected" line.
    handlers.connected({}, {}, false);
    expect(onReconnected).not.toHaveBeenCalled();
    expect(debugLinesContaining(debug, 'reconnected')).toHaveLength(0);
    // One failure episode: an abnormal close plus the retry connect.
    handlers.closed({ wasClean: false, code: 1006 });
    handlers.connected({}, {}, true);
    expect(onReconnected).toHaveBeenCalledOnce();
    expect(debugLinesContaining(debug, 'reconnected')).toHaveLength(1);
    // The next episode signals again — every reconnect reconciles once.
    handlers.closed({ wasClean: false, code: 1006 });
    handlers.connected({}, {}, true);
    expect(onReconnected).toHaveBeenCalledTimes(2);
    debug.mockRestore();
  });

  it('passes the reconnect hook through all three streams', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    const onReconnected = vi.fn();
    startUserEventsStream(vi.fn(), onReconnected);
    clientHandlers(0).connected({}, {}, true);
    expect(onReconnected).toHaveBeenCalledTimes(1);

    startPresenceEventsStream(vi.fn(), onReconnected);
    clientHandlers(1).connected({}, {}, true);
    expect(onReconnected).toHaveBeenCalledTimes(2);
    debug.mockRestore();
  });
});

/**
 * TODO_V6 #V6-2 — store-side wiring of the real-time event stream.
 *
 * The transport (`src/api/realtime.ts`) is mocked; these tests drive the
 * captured event handler directly and pin the store's policy:
 *  - the stream starts once the session is verified, never before;
 *  - events coalesce (250 ms debounce) into one targeted refetch per
 *    held ticket, or one list refresh when membership may have changed;
 *  - a refetch replaces the stored row; a failed one keeps it;
 *  - logout disposes the stream and drops anything queued.
 *
 * Fake timers make the debounce window deterministic; the microtask drain
 * after advancing lets each refetch's `.then` land before assertions.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useTicketStore } from '../../src/store/useTicketStore';
import * as api from '../../src/api/modules';
import {
  startTicketEventsStream,
  startUserEventsStream,
  startPresenceEventsStream,
  type TicketEvent,
} from '../../src/api/realtime';
import type { EnterpriseTicket } from '../../src/types/ticketing';

vi.mock('../../src/api/modules');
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
vi.mock('../../src/api/realtime', () => ({
  startTicketEventsStream: vi.fn(),
  // The store imports all three streams from this module (V6-2 ticket
  // events, V6-3 notifications, V6-4 presence); the factory must export
  // every name it pulls in or bootstrap throws on the undefined import.
  startUserEventsStream: vi.fn(),
  startPresenceEventsStream: vi.fn(),
}));

const mockedStartStream = vi.mocked(startTicketEventsStream);

const iso = () => new Date().toISOString();

function ticketA(over: Partial<EnterpriseTicket> = {}): EnterpriseTicket {
  return {
    id: 'INC-1',
    serverId: 'uuid-a',
    subject: 'Test ticket',
    description: 'd',
    status: 'open',
    priority: 'medium',
    category: 'Infrastructure & Cloud',
    requester: {
      id: 'r1',
      name: 'Req User',
      email: 'r@x.com',
      role: 'requester',
      department: 'IT',
      avatarInitials: 'RU',
      onlineStatus: 'online',
    },
    assigneeId: null,
    assignedTeam: 'Platform SRE',
    environment: 'Production',
    affectedAssetId: 'ASSET-1',
    slaTargetMinutes: 240,
    slaRemainingMinutes: 120,
    tags: [],
    subtasks: [],
    comments: [],
    auditLogs: [],
    resolutionNotes: '',
    createdAt: iso(),
    updatedAt: iso(),
    ...over,
  };
}

const adminProfile = {
  id: 'u1',
  name: 'System Admin',
  email: 'admin@x.com',
  role: 'admin' as const,
  department: 'IT',
  avatarInitials: 'SA',
  onlineStatus: 'online' as const,
  permissions: ['ticket.read', 'ticket.update'],
};

/** The dispose function handed to the stream, fresh per test. */
let disposeStream: ReturnType<typeof vi.fn>;

/** The handler the store registered with the transport. */
function eventHandler(): (event: TicketEvent) => void {
  return mockedStartStream.mock.calls[0][0] as (event: TicketEvent) => void;
}

/** Fire the debounce window and drain the refetch promise chains. */
async function flushEvents(): Promise<void> {
  await vi.advanceTimersByTimeAsync(300);
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

async function setConnected(connected: boolean) {
  const { setToken } = await import('../../src/api/client');
  setToken(connected ? 'tok' : null);
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  disposeStream = vi.fn();
  mockedStartStream.mockReturnValue(disposeStream);
  vi.mocked(api.apiMe).mockResolvedValue(adminProfile);
  vi.mocked(api.apiFetchTickets).mockResolvedValue([]);
  vi.mocked(api.apiFetchMacros).mockResolvedValue([]);
  vi.mocked(api.apiFetchRoutingRules).mockResolvedValue([]);
  vi.mocked(api.apiFetchUsers).mockResolvedValue([]);
  vi.mocked(api.apiFetchAgents).mockResolvedValue([]);
  vi.mocked(api.apiFetchReferenceValues).mockResolvedValue([]);
  vi.mocked(api.apiFetchSystemSettings).mockResolvedValue({
    slaAtRiskThresholdMinutes: 30,
  });
  vi.mocked(api.apiFetchNotifications).mockResolvedValue({
    items: [],
    nextCursor: null,
    unreadCount: 0,
  });
  vi.mocked(api.apiFetchUsersOnline).mockResolvedValue([]);
  vi.mocked(api.apiFetchTicket).mockResolvedValue(ticketA());
  useTicketStore.setState({
    tickets: [],
    ticketsLoaded: false,
    sessionReady: false,
    toasts: [],
  });
  await setConnected(false);
});

afterEach(() => {
  // logout() stops the stream and clears the module-level queue/timer, so
  // no state leaks into the next test.
  useTicketStore.getState().logout();
  vi.useRealTimers();
});

describe('stream lifecycle', () => {
  it('starts the stream once the session is verified', async () => {
    await setConnected(true);
    await useTicketStore.getState().bootstrap();
    expect(mockedStartStream).toHaveBeenCalledOnce();
    expect(typeof eventHandler()).toBe('function');
  });

  it('does not start the stream when the session cannot be verified', async () => {
    await setConnected(true);
    vi.mocked(api.apiMe).mockRejectedValue(new Error('401'));
    await useTicketStore.getState().bootstrap();
    expect(mockedStartStream).not.toHaveBeenCalled();
  });

  it('does not open a second stream on a repeated bootstrap', async () => {
    await setConnected(true);
    await useTicketStore.getState().bootstrap();
    await useTicketStore.getState().bootstrap();
    expect(mockedStartStream).toHaveBeenCalledOnce();
  });

  it('an event arriving before the list has loaded is reconciled by a list refresh', async () => {
    let resolveTickets!: (tickets: EnterpriseTicket[]) => void;
    vi.mocked(api.apiFetchTickets).mockReturnValue(
      new Promise<EnterpriseTicket[]>((resolve) => {
        resolveTickets = resolve;
      }),
    );
    await setConnected(true);
    const bootstrapPromise = useTicketStore.getState().bootstrap();
    // Let phase 1 (`me`) resolve — identity lands before phase 2's fetches,
    // so the stream is already up while the list is still loading.
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(mockedStartStream).toHaveBeenCalledOnce();
    eventHandler()({ type: 'ticket.updated', ticketId: 'uuid-a', ticketNumber: 'INC-1' });
    await vi.advanceTimersByTimeAsync(300);
    // uuid-a is not in the (still empty) list → the flush queues a refresh
    // that coalesces with phase 2's own fetch.
    expect(api.apiFetchTickets).toHaveBeenCalledTimes(2);
    resolveTickets([ticketA()]);
    await bootstrapPromise;
    expect(useTicketStore.getState().tickets).toHaveLength(1);
  });

  it('logout disposes the stream and drops queued work', async () => {
    await setConnected(true);
    vi.mocked(api.apiFetchTickets).mockResolvedValue([ticketA()]);
    await useTicketStore.getState().bootstrap();
    eventHandler()({ type: 'ticket.updated', ticketId: 'uuid-a', ticketNumber: 'INC-1' });

    useTicketStore.getState().logout();
    expect(disposeStream).toHaveBeenCalledOnce();

    // The pending flush timer was cleared, and even a handler invoked after
    // logout (defence in depth — the real stream is gone) is inert because
    // the session no longer exists.
    await setConnected(false);
    eventHandler()({ type: 'ticket.updated', ticketId: 'uuid-a', ticketNumber: 'INC-1' });
    await vi.advanceTimersByTimeAsync(300);
    expect(api.apiFetchTicket).not.toHaveBeenCalled();
    expect(api.apiFetchTickets).toHaveBeenCalledOnce(); // bootstrap only
  });
});

describe('event policy', () => {
  async function bootstrapWith(...tickets: EnterpriseTicket[]) {
    await setConnected(true);
    vi.mocked(api.apiFetchTickets).mockResolvedValue(tickets);
    await useTicketStore.getState().bootstrap();
  }

  it('coalesces a burst of updates for one ticket into a single targeted refetch', async () => {
    await bootstrapWith(ticketA());
    eventHandler()({ type: 'ticket.updated', ticketId: 'uuid-a', ticketNumber: 'INC-1' });
    eventHandler()({ type: 'ticket.status_changed', ticketId: 'uuid-a', ticketNumber: 'INC-1' });
    eventHandler()({ type: 'comment.added', ticketId: 'uuid-a', ticketNumber: 'INC-1' });
    // Debounced: nothing fires inside the window.
    expect(api.apiFetchTicket).not.toHaveBeenCalled();
    await flushEvents();
    expect(api.apiFetchTicket).toHaveBeenCalledOnce();
    expect(api.apiFetchTicket).toHaveBeenCalledWith('uuid-a');
    expect(api.apiFetchTickets).toHaveBeenCalledOnce(); // bootstrap only
  });

  it('refetches each held ticket once for a multi-ticket burst', async () => {
    await bootstrapWith(ticketA(), ticketA({ id: 'INC-2', serverId: 'uuid-b' }));
    eventHandler()({ type: 'ticket.updated', ticketId: 'uuid-a', ticketNumber: 'INC-1' });
    eventHandler()({ type: 'ticket.updated', ticketId: 'uuid-b', ticketNumber: 'INC-2' });
    eventHandler()({ type: 'ticket.updated', ticketId: 'uuid-a', ticketNumber: 'INC-1' });
    await flushEvents();
    expect(api.apiFetchTicket).toHaveBeenCalledTimes(2);
    expect(api.apiFetchTicket).toHaveBeenNthCalledWith(1, 'uuid-a');
    expect(api.apiFetchTicket).toHaveBeenNthCalledWith(2, 'uuid-b');
  });

  it('replaces the stored row with the refetched ticket', async () => {
    const fresh = ticketA({
      status: 'in_progress',
      subject: 'Updated subject',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });
    await bootstrapWith(ticketA());
    vi.mocked(api.apiFetchTicket).mockResolvedValue(fresh);
    eventHandler()({ type: 'ticket.status_changed', ticketId: 'uuid-a', ticketNumber: 'INC-1' });
    await flushEvents();
    expect(useTicketStore.getState().tickets[0]).toEqual(fresh);
  });

  it('keeps the current row when the targeted refetch fails (silently)', async () => {
    // One captured fixture — `ticketA()` stamps Date.now() per call, so two
    // calls would never deep-compare equal.
    const held = ticketA();
    await bootstrapWith(held);
    vi.mocked(api.apiFetchTicket).mockRejectedValue(new Error('500'));
    eventHandler()({ type: 'ticket.updated', ticketId: 'uuid-a', ticketNumber: 'INC-1' });
    await flushEvents();
    expect(useTicketStore.getState().tickets[0]).toEqual(held);
    expect(useTicketStore.getState().toasts).toHaveLength(0);
  });

  it('falls back to a list refresh for created/deleted events', async () => {
    await bootstrapWith(ticketA());
    eventHandler()({ type: 'ticket.created', ticketId: 'uuid-new', ticketNumber: 'INC-2' });
    await flushEvents();
    expect(api.apiFetchTickets).toHaveBeenCalledTimes(2);
    expect(api.apiFetchTicket).not.toHaveBeenCalled();

    eventHandler()({ type: 'ticket.deleted', ticketId: 'uuid-a', ticketNumber: 'INC-1' });
    await flushEvents();
    expect(api.apiFetchTickets).toHaveBeenCalledTimes(3);
    expect(api.apiFetchTicket).not.toHaveBeenCalled();
  });

  it('falls back to a list refresh for an event about a ticket not in the list', async () => {
    await bootstrapWith(ticketA());
    eventHandler()({ type: 'ticket.updated', ticketId: 'uuid-ghost', ticketNumber: 'INC-9' });
    await flushEvents();
    expect(api.apiFetchTickets).toHaveBeenCalledTimes(2);
    expect(api.apiFetchTicket).not.toHaveBeenCalled();
  });

  it('a mixed burst resolves to a single list refresh (membership wins over targeted)', async () => {
    await bootstrapWith(ticketA());
    eventHandler()({ type: 'ticket.updated', ticketId: 'uuid-a', ticketNumber: 'INC-1' });
    eventHandler()({ type: 'ticket.deleted', ticketId: 'uuid-other', ticketNumber: null });
    await flushEvents();
    expect(api.apiFetchTickets).toHaveBeenCalledTimes(2);
    expect(api.apiFetchTicket).not.toHaveBeenCalled();
  });

  it('matches by display number when the stored row has no serverId, and still reconciles via the list', async () => {
    await bootstrapWith(ticketA({ serverId: undefined }));
    eventHandler()({ type: 'comment.added', ticketId: 'uuid-a', ticketNumber: 'INC-1' });
    await flushEvents();
    // The flush can only target rows held by serverId; without one it must
    // reconcile the list rather than refetch a row it cannot locate.
    expect(api.apiFetchTickets).toHaveBeenCalledTimes(2);
    expect(api.apiFetchTicket).not.toHaveBeenCalled();
  });

  it('ignores events once the session is gone (flush guard)', async () => {
    await bootstrapWith(ticketA());
    await setConnected(false);
    useTicketStore.setState({ sessionReady: false });
    eventHandler()({ type: 'ticket.updated', ticketId: 'uuid-a', ticketNumber: 'INC-1' });
    await vi.advanceTimersByTimeAsync(300);
    expect(api.apiFetchTicket).not.toHaveBeenCalled();
    expect(api.apiFetchTickets).toHaveBeenCalledOnce();
  });
});

// ---- Reconnect reconciliation (TODO_V6 #V6-5) ----

describe('reconnect reconciliation (V6-5)', () => {
  /** The reconcile hook the store handed the ticket stream starter. */
  function reconcileHook(): () => void {
    return mockedStartStream.mock.calls[0][1] as () => void;
  }

  async function bootstrapAdmin(): Promise<void> {
    await setConnected(true);
    vi.mocked(api.apiFetchTickets).mockResolvedValue([ticketA()]);
    await useTicketStore.getState().bootstrap();
  }

  it('passes a reconcile hook to all three stream starters', async () => {
    await setConnected(true);
    await useTicketStore.getState().bootstrap();
    expect(mockedStartStream.mock.calls[0][1]).toBeTypeOf('function');
    expect(vi.mocked(startUserEventsStream).mock.calls[0][1]).toBeTypeOf('function');
    expect(vi.mocked(startPresenceEventsStream).mock.calls[0][1]).toBeTypeOf('function');
  });

  it('refetches the event-touched surfaces once after a reconnection', async () => {
    await bootstrapAdmin();
    reconcileHook()();
    await vi.advanceTimersByTimeAsync(800);
    for (let i = 0; i < 5; i++) await Promise.resolve();
    // Bootstrap fetched each once; the reconcile pass fetches each once more
    // — tickets (which also reconciles the open drawer, same store), the
    // notification inbox and the presence snapshot.
    expect(api.apiFetchTickets).toHaveBeenCalledTimes(2);
    expect(api.apiFetchNotifications).toHaveBeenCalledTimes(2);
    expect(api.apiFetchUsersOnline).toHaveBeenCalledTimes(2);
    expect(useTicketStore.getState().toasts).toHaveLength(0);
  });

  it('collapses the three streams reconnecting into a single pass', async () => {
    await bootstrapAdmin();
    const hook = reconcileHook();
    // Each stream reconnects independently — one flap fires the hook up to
    // three times inside the debounce window.
    hook();
    hook();
    hook();
    await vi.advanceTimersByTimeAsync(800);
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(api.apiFetchTickets).toHaveBeenCalledTimes(2);
    expect(api.apiFetchNotifications).toHaveBeenCalledTimes(2);
    expect(api.apiFetchUsersOnline).toHaveBeenCalledTimes(2);
  });

  it('is a no-op once the session is gone', async () => {
    await bootstrapAdmin();
    const hook = reconcileHook();
    useTicketStore.getState().logout();
    await setConnected(false);
    // A reconnect hook that lands after logout (the real socket is being
    // disposed) must never schedule a pass against the wiped state.
    hook();
    await vi.advanceTimersByTimeAsync(800);
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(api.apiFetchTickets).toHaveBeenCalledOnce(); // bootstrap only
    expect(api.apiFetchNotifications).toHaveBeenCalledOnce();
    expect(api.apiFetchUsersOnline).toHaveBeenCalledOnce();
  });
});

/**
 * TODO_V6 #V6-3 — store-side wiring of the notification stream and the
 * bell/history actions (`src/store/useTicketStore.ts`).
 *
 * The transport (`src/api/realtime.ts`) and the API module are mocked; these
 * tests drive the captured push handler directly and pin the store's policy:
 *  - the stream starts with the session (bootstrap) and dies on logout;
 *  - a push is a complete snapshot: prepend + badge + toast, deduped by id,
 *    capped, and inert once the session is gone;
 *  - page fetches are silent on failure (the bell must never toast on boot);
 *  - read-state mutations are optimistic-guarded and mid-flight-logout safe.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useTicketStore } from '../../src/store/useTicketStore';
import * as api from '../../src/api/modules';
import { startUserEventsStream } from '../../src/api/realtime';
import type { AppNotification, NotificationPage } from '../../src/api/modules';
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
  startUserEventsStream: vi.fn(),
  // V6-4: the store pulls the presence stream from the same module.
  startPresenceEventsStream: vi.fn(),
}));

const mockedStartUserEvents = vi.mocked(startUserEventsStream);

const iso = () => new Date().toISOString();

function notif(over: Partial<AppNotification> = {}): AppNotification {
  return {
    id: 'n1',
    type: 'TICKET_ASSIGNED',
    ticketId: 'uuid-1',
    ticketNumber: 'INC-1',
    subject: 'Printer offline',
    actorName: 'System Admin',
    detail: null,
    read: false,
    createdAt: iso(),
    ...over,
  };
}

function page(over: Partial<NotificationPage> = {}): NotificationPage {
  return { items: [notif()], nextCursor: null, unreadCount: 1, ...over };
}

function ticketA(over: Partial<EnterpriseTicket> = {}): EnterpriseTicket {
  return {
    id: 'INC-1',
    serverId: 'uuid-1',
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

/** The handler the store registered with the notification transport. */
function pushHandler(): (notification: AppNotification) => void {
  return mockedStartUserEvents.mock.calls[0][0] as (notification: AppNotification) => void;
}

async function setConnected(connected: boolean) {
  const { setToken } = await import('../../src/api/client');
  setToken(connected ? 'tok' : null);
}

/** Bootstrap with every phase-2 fetch resolved to an empty/safe value. */
async function bootstrapAdmin() {
  await setConnected(true);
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
  vi.mocked(api.apiFetchNotifications).mockResolvedValue(page({ items: [], unreadCount: 0 }));
  vi.mocked(api.apiFetchUsersOnline).mockResolvedValue([]);
  await useTicketStore.getState().bootstrap();
}

beforeEach(() => {
  vi.clearAllMocks();
  disposeStream = vi.fn();
  mockedStartUserEvents.mockReturnValue(disposeStream);
  vi.mocked(api.apiMarkNotificationRead).mockResolvedValue(true);
  vi.mocked(api.apiMarkAllNotificationsRead).mockResolvedValue(1);
  useTicketStore.setState({
    tickets: [],
    ticketsLoaded: false,
    sessionReady: false,
    toasts: [],
    notifications: [],
    notificationsUnread: 0,
    notificationsCursor: null,
    notificationsLoading: false,
    selectedTicketId: null,
  });
});

afterEach(() => {
  // logout() stops the stream and clears the module-level dispose handle,
  // so no subscription state leaks into the next test.
  useTicketStore.getState().logout();
});

describe('stream lifecycle', () => {
  it('bootstrap starts the stream once and fetches page 1', async () => {
    await bootstrapAdmin();
    expect(mockedStartUserEvents).toHaveBeenCalledOnce();
    expect(typeof pushHandler()).toBe('function');
    // Phase 2 pulls the first page so the bell has a badge before any push.
    expect(api.apiFetchNotifications).toHaveBeenCalledOnce();
  });

  it('does not open a second stream on a repeated bootstrap', async () => {
    await bootstrapAdmin();
    await useTicketStore.getState().bootstrap();
    expect(mockedStartUserEvents).toHaveBeenCalledOnce();
  });

  it('logout disposes the stream and wipes the notification state', async () => {
    await bootstrapAdmin();
    vi.mocked(api.apiFetchNotifications).mockResolvedValue(
      page({ items: [notif()], nextCursor: 'cur', unreadCount: 2 }),
    );
    await useTicketStore.getState().refreshNotifications();
    expect(useTicketStore.getState().notifications).toHaveLength(1);

    useTicketStore.getState().logout();
    expect(disposeStream).toHaveBeenCalledOnce();
    const s = useTicketStore.getState();
    expect(s.notifications).toEqual([]);
    expect(s.notificationsUnread).toBe(0);
    expect(s.notificationsCursor).toBeNull();
    expect(s.notificationsLoading).toBe(false);
  });

  it('a push landing after logout is inert (session guards)', async () => {
    await bootstrapAdmin();
    const handler = pushHandler();
    useTicketStore.getState().logout();
    // logout() toasts "Signed out" itself — clear it so the assertion is
    // about what the handler adds, not about the logout.
    useTicketStore.setState({ toasts: [] });
    await setConnected(false);
    useTicketStore.setState({ sessionReady: false });

    handler(notif());
    expect(useTicketStore.getState().notifications).toEqual([]);
    expect(useTicketStore.getState().toasts).toEqual([]);
  });
});

describe('push policy', () => {
  beforeEach(async () => {
    await bootstrapAdmin();
  });

  it('prepends a snapshot, raises the badge and toasts with the ticket number', () => {
    pushHandler()(notif({ ticketNumber: 'INC-9', subject: 'VPN down' }));
    const s = useTicketStore.getState();
    expect(s.notifications[0].ticketNumber).toBe('INC-9');
    expect(s.notificationsUnread).toBe(1);
    expect(s.toasts).toHaveLength(1);
    // The interpolated ticket number survives in both locales.
    expect(s.toasts[0].message).toContain('INC-9');
    expect(s.toasts[0].tone).toBe('info');
  });

  it('toasts a RESOLVED push with the success tone', () => {
    pushHandler()(notif({ type: 'RESOLVED', ticketNumber: 'INC-5' }));
    const s = useTicketStore.getState();
    expect(s.toasts).toHaveLength(1);
    expect(s.toasts[0].tone).toBe('success');
  });

  it('ignores a duplicate push (same id) — no duplicate row, badge or toast', () => {
    const n = notif();
    pushHandler()(n);
    pushHandler()(n);
    const s = useTicketStore.getState();
    expect(s.notifications).toHaveLength(1);
    expect(s.notificationsUnread).toBe(1);
    expect(s.toasts).toHaveLength(1);
  });

  it('a read push prepends without raising the badge', () => {
    pushHandler()(notif({ read: true }));
    const s = useTicketStore.getState();
    expect(s.notifications).toHaveLength(1);
    expect(s.notificationsUnread).toBe(0);
  });

  it('caps the held list at 200 rows, newest first', () => {
    const filler = Array.from({ length: 200 }, (_, i) =>
      notif({ id: `old-${i}`, read: true }),
    );
    useTicketStore.setState({ notifications: filler, notificationsUnread: 0 });

    pushHandler()(notif({ id: 'fresh' }));
    const s = useTicketStore.getState();
    expect(s.notifications).toHaveLength(200);
    expect(s.notifications[0].id).toBe('fresh');
    // 200 fillers + 1 push = 201 → the oldest (old-199) is pruned.
    expect(s.notifications[199].id).toBe('old-198');
  });
});

describe('refreshNotifications', () => {
  it('adopts page 1 (list, cursor, server-side unread count)', async () => {
    await setConnected(true);
    vi.mocked(api.apiFetchNotifications).mockResolvedValue(
      page({ items: [notif({ id: 'a' }), notif({ id: 'b', read: true })], nextCursor: 'c1', unreadCount: 4 }),
    );
    await useTicketStore.getState().refreshNotifications();
    const s = useTicketStore.getState();
    expect(s.notifications.map((n) => n.id)).toEqual(['a', 'b']);
    expect(s.notificationsCursor).toBe('c1');
    // The badge is the server total, not the held page's unread rows.
    expect(s.notificationsUnread).toBe(4);
    expect(s.notificationsLoading).toBe(false);
  });

  it('fails silently — no toast, state untouched', async () => {
    await setConnected(true);
    vi.mocked(api.apiFetchNotifications).mockRejectedValue(new Error('500'));
    await useTicketStore.getState().refreshNotifications();
    expect(useTicketStore.getState().toasts).toEqual([]);
    expect(useTicketStore.getState().notifications).toEqual([]);
    expect(useTicketStore.getState().notificationsLoading).toBe(false);
  });

  it('discards the page when the session ended mid-flight', async () => {
    await setConnected(true);
    let resolvePage!: (p: NotificationPage) => void;
    vi.mocked(api.apiFetchNotifications).mockReturnValue(
      new Promise<NotificationPage>((resolve) => {
        resolvePage = resolve;
      }),
    );
    const promise = useTicketStore.getState().refreshNotifications();
    useTicketStore.getState().logout();
    await setConnected(false);
    resolvePage(page({ items: [notif({ id: 'ghost' })], unreadCount: 9 }));
    await promise;
    expect(useTicketStore.getState().notifications).toEqual([]);
    expect(useTicketStore.getState().notificationsUnread).toBe(0);
  });

  it('does nothing when disconnected', async () => {
    await setConnected(false);
    await useTicketStore.getState().refreshNotifications();
    expect(api.apiFetchNotifications).not.toHaveBeenCalled();
  });
});

describe('loadMoreNotifications', () => {
  it('is a no-op without a cursor', async () => {
    await setConnected(true);
    await useTicketStore.getState().loadMoreNotifications();
    expect(api.apiFetchNotifications).not.toHaveBeenCalled();
  });

  it('appends the next page, deduping rows a live push already added', async () => {
    await setConnected(true);
    useTicketStore.setState({
      notifications: [notif({ id: 'a' }), notif({ id: 'b' })],
      notificationsCursor: 'c1',
      notificationsUnread: 2,
    });
    vi.mocked(api.apiFetchNotifications).mockResolvedValue(
      page({
        // 'b' arrived via a push between the cursor computation and this call.
        items: [notif({ id: 'b' }), notif({ id: 'c', read: true })],
        nextCursor: null,
        unreadCount: 3,
      }),
    );
    await useTicketStore.getState().loadMoreNotifications();
    const s = useTicketStore.getState();
    expect(s.notifications.map((n) => n.id)).toEqual(['a', 'b', 'c']);
    expect(s.notificationsCursor).toBeNull();
    expect(s.notificationsUnread).toBe(3);
    expect(api.apiFetchNotifications).toHaveBeenCalledWith(api.NOTIFICATIONS_PAGE_SIZE, 'c1');
  });

  it('keeps the loaded rows when the page fetch fails (silent, retryable)', async () => {
    await setConnected(true);
    useTicketStore.setState({
      notifications: [notif({ id: 'a' })],
      notificationsCursor: 'c1',
    });
    vi.mocked(api.apiFetchNotifications).mockRejectedValue(new Error('500'));
    await useTicketStore.getState().loadMoreNotifications();
    const s = useTicketStore.getState();
    expect(s.notifications.map((n) => n.id)).toEqual(['a']);
    expect(s.notificationsCursor).toBe('c1'); // the button stays for a retry
    expect(s.toasts).toEqual([]);
    expect(s.notificationsLoading).toBe(false);
  });
});

describe('markNotificationRead', () => {
  it('marks an unread row read and lowers the badge', async () => {
    await setConnected(true);
    useTicketStore.setState({
      notifications: [notif({ id: 'a' }), notif({ id: 'b', read: true })],
      notificationsUnread: 2,
    });
    await useTicketStore.getState().markNotificationRead('a');
    const s = useTicketStore.getState();
    expect(api.apiMarkNotificationRead).toHaveBeenCalledWith('a');
    expect(s.notifications[0].read).toBe(true);
    expect(s.notificationsUnread).toBe(1);
  });

  it('skips the API for an already-read or unknown row', async () => {
    await setConnected(true);
    useTicketStore.setState({
      notifications: [notif({ id: 'a', read: true })],
      notificationsUnread: 0,
    });
    await useTicketStore.getState().markNotificationRead('a');
    await useTicketStore.getState().markNotificationRead('nope');
    expect(api.apiMarkNotificationRead).not.toHaveBeenCalled();
  });

  it('leaves state untouched when the server says the row is not the caller\'s', async () => {
    await setConnected(true);
    useTicketStore.setState({ notifications: [notif({ id: 'a' })], notificationsUnread: 1 });
    vi.mocked(api.apiMarkNotificationRead).mockResolvedValue(false);
    await useTicketStore.getState().markNotificationRead('a');
    const s = useTicketStore.getState();
    expect(s.notifications[0].read).toBe(false);
    expect(s.notificationsUnread).toBe(1);
    expect(s.toasts).toEqual([]);
  });

  it('toasts an error and keeps the unread state when the call fails', async () => {
    await setConnected(true);
    useTicketStore.setState({ notifications: [notif({ id: 'a' })], notificationsUnread: 1 });
    vi.mocked(api.apiMarkNotificationRead).mockRejectedValue(new Error('boom'));
    await useTicketStore.getState().markNotificationRead('a');
    const s = useTicketStore.getState();
    expect(s.toasts).toHaveLength(1);
    expect(s.toasts[0].tone).toBe('error');
    expect(s.toasts[0].message).toContain('boom');
    expect(s.notifications[0].read).toBe(false);
    expect(s.notificationsUnread).toBe(1);
  });
});

describe('markAllNotificationsRead', () => {
  it('marks every held row read and zeroes the badge', async () => {
    await setConnected(true);
    useTicketStore.setState({
      notifications: [notif({ id: 'a' }), notif({ id: 'b' })],
      notificationsUnread: 5, // server total exceeds the held subset
    });
    await useTicketStore.getState().markAllNotificationsRead();
    const s = useTicketStore.getState();
    expect(api.apiMarkAllNotificationsRead).toHaveBeenCalledOnce();
    expect(s.notifications.every((n) => n.read)).toBe(true);
    expect(s.notificationsUnread).toBe(0);
  });

  it('skips the API when nothing is unread', async () => {
    await setConnected(true);
    useTicketStore.setState({ notificationsUnread: 0 });
    await useTicketStore.getState().markAllNotificationsRead();
    expect(api.apiMarkAllNotificationsRead).not.toHaveBeenCalled();
  });

  it('toasts an error and keeps the unread state when the call fails', async () => {
    await setConnected(true);
    useTicketStore.setState({
      notifications: [notif({ id: 'a' })],
      notificationsUnread: 1,
    });
    vi.mocked(api.apiMarkAllNotificationsRead).mockRejectedValue(new Error('boom'));
    await useTicketStore.getState().markAllNotificationsRead();
    const s = useTicketStore.getState();
    expect(s.toasts).toHaveLength(1);
    expect(s.toasts[0].tone).toBe('error');
    expect(s.notificationsUnread).toBe(1);
    expect(s.notifications[0].read).toBe(false);
  });
});

describe('openNotification', () => {
  it('is a no-op for an unknown id', () => {
    useTicketStore.getState().openNotification('nope');
    expect(api.apiMarkNotificationRead).not.toHaveBeenCalled();
    expect(useTicketStore.getState().selectedTicketId).toBeNull();
  });

  it('marks read and opens a held ticket matched by serverId', async () => {
    await setConnected(true);
    useTicketStore.setState({
      tickets: [ticketA()],
      notifications: [notif({ id: 'a', ticketId: 'uuid-1', ticketNumber: 'INC-1' })],
      notificationsUnread: 1,
    });
    useTicketStore.getState().openNotification('a');
    await vi.waitFor(() => {
      expect(useTicketStore.getState().notifications[0].read).toBe(true);
    });
    expect(useTicketStore.getState().selectedTicketId).toBe('INC-1');
  });

  it('matches by display number when the held row has no serverId', async () => {
    await setConnected(true);
    useTicketStore.setState({
      tickets: [ticketA({ serverId: undefined })],
      notifications: [notif({ id: 'a', ticketId: 'uuid-ghost', ticketNumber: 'INC-1', read: true })],
      notificationsUnread: 0,
    });
    useTicketStore.getState().openNotification('a');
    expect(useTicketStore.getState().selectedTicketId).toBe('INC-1');
    // Already read — no mutation call.
    expect(api.apiMarkNotificationRead).not.toHaveBeenCalled();
  });

  it('still marks read when the ticket is not held (snapshot outlives the ticket)', async () => {
    await setConnected(true);
    useTicketStore.setState({
      tickets: [],
      notifications: [notif({ id: 'a', ticketId: 'uuid-gone', ticketNumber: 'INC-404' })],
      notificationsUnread: 1,
    });
    useTicketStore.getState().openNotification('a');
    await vi.waitFor(() => {
      expect(useTicketStore.getState().notificationsUnread).toBe(0);
    });
    expect(useTicketStore.getState().selectedTicketId).toBeNull();
  });
});

/**
 * TODO_V6 #V6-3 — the notifications API module (`src/api/modules/notifications.ts`).
 *
 * The functions are thin pass-throughs (no mapping — a notification snapshot
 * is already the UI shape), so what is pinned here is the *contract*:
 *  - the page size and cursor semantics sent to the server (keyset paging);
 *  - the network-only fetch policy (the bell must never show a stale cache);
 *  - the returned envelopes (page → `{items, nextCursor, unreadCount}`,
 *    mutations → boolean / number).
 *
 * Variable types are compared against the live backend schema by
 * `schemaContract.spec.ts`; this file pins what the client actually sends.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as api from '../../src/api/modules';
import type { NotificationPage } from '../../src/api/modules';

const queryMock = vi.fn();
const mutateMock = vi.fn();

vi.mock('../../src/api/client', () => ({
  apolloClient: {
    query: (...args: unknown[]) => queryMock(...args),
    mutate: (...args: unknown[]) => mutateMock(...args),
  },
  setToken: vi.fn(),
  getToken: vi.fn(() => null),
}));

function page(over: Partial<NotificationPage> = {}): NotificationPage {
  return {
    items: [
      {
        id: 'n1',
        type: 'TICKET_ASSIGNED',
        ticketId: 'uuid-1',
        ticketNumber: 'INC-1',
        subject: 'Printer offline',
        actorName: 'System Admin',
        detail: null,
        read: false,
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    ],
    nextCursor: null,
    unreadCount: 1,
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('apiFetchNotifications', () => {
  it('requests page 1 with the default page size and a null cursor', async () => {
    queryMock.mockResolvedValue({ data: { notifications: page() } });
    const result = await api.apiFetchNotifications();

    expect(result.items).toHaveLength(1);
    expect(result.unreadCount).toBe(1);

    const options = queryMock.mock.calls[0][0];
    expect(options.variables).toEqual({ limit: api.NOTIFICATIONS_PAGE_SIZE, cursor: null });
    // The bell must never render a stale cache page.
    expect(options.fetchPolicy).toBe('network-only');
    expect(options.query).toBeDefined();
  });

  it('passes an explicit cursor through for lazy-loaded pages', async () => {
    queryMock.mockResolvedValue({ data: { notifications: page({ nextCursor: 'cur2' }) } });
    const result = await api.apiFetchNotifications(10, 'cur1');

    expect(result.nextCursor).toBe('cur2');
    expect(queryMock.mock.calls[0][0].variables).toEqual({ limit: 10, cursor: 'cur1' });
  });
});

describe('apiMarkNotificationRead', () => {
  it('sends the id and returns the server boolean', async () => {
    mutateMock.mockResolvedValue({ data: { markNotificationRead: true } });
    await expect(api.apiMarkNotificationRead('n1')).resolves.toBe(true);
    expect(mutateMock.mock.calls[0][0].variables).toEqual({ id: 'n1' });
  });

  it('relays a false result (row is not the caller\'s) without throwing', async () => {
    mutateMock.mockResolvedValue({ data: { markNotificationRead: false } });
    await expect(api.apiMarkNotificationRead('other')).resolves.toBe(false);
  });
});

describe('apiMarkAllNotificationsRead', () => {
  it('returns how many rows the server changed', async () => {
    mutateMock.mockResolvedValue({ data: { markAllNotificationsRead: 3 } });
    await expect(api.apiMarkAllNotificationsRead()).resolves.toBe(3);
    // No variables — the operation declares none.
    expect(mutateMock.mock.calls[0][0].variables).toBeUndefined();
  });
});

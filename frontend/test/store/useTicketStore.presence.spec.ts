/**
 * TODO_V6 #V6-4 — store-side wiring of the presence stream.
 *
 * The transport (`src/api/realtime.ts`) and the API module are mocked; these
 * tests drive the captured transition handler directly and pin the store's
 * policy:
 *  - the stream starts with the session (bootstrap) and dies on logout;
 *  - bootstrap seeds `onlineUserIds` from the `usersOnline` snapshot;
 *  - a transition is membership-only: add on `online`, remove on `offline`,
 *    idempotent in both directions, inert once the session is gone;
 *  - the snapshot fetch is best-effort: a failure leaves the set untouched
 *    and toasts nothing (presence is decoration, not a workflow).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useTicketStore } from '../../src/store/useTicketStore';
import * as api from '../../src/api/modules';
import { startPresenceEventsStream, type PresenceEvent } from '../../src/api/realtime';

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
  startPresenceEventsStream: vi.fn(),
}));

const mockedStartPresence = vi.mocked(startPresenceEventsStream);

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

/** The handler the store registered with the presence transport. */
function transitionHandler(): (event: PresenceEvent) => void {
  return mockedStartPresence.mock.calls[0][0] as (event: PresenceEvent) => void;
}

async function setConnected(connected: boolean) {
  const { setToken } = await import('../../src/api/client');
  setToken(connected ? 'tok' : null);
}

/** Bootstrap with every phase-2 fetch resolved to an empty/safe value. */
async function bootstrapAdmin(online: string[] = []) {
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
  vi.mocked(api.apiFetchNotifications).mockResolvedValue({
    items: [],
    nextCursor: null,
    unreadCount: 0,
  });
  vi.mocked(api.apiFetchUsersOnline).mockResolvedValue(online);
  await useTicketStore.getState().bootstrap();
}

beforeEach(() => {
  vi.clearAllMocks();
  disposeStream = vi.fn();
  mockedStartPresence.mockReturnValue(disposeStream);
  useTicketStore.setState({
    tickets: [],
    ticketsLoaded: false,
    sessionReady: false,
    toasts: [],
    onlineUserIds: [],
  });
});

afterEach(() => {
  // logout() stops the stream and clears the module-level dispose handle,
  // so no subscription state leaks into the next test.
  useTicketStore.getState().logout();
});

describe('stream lifecycle', () => {
  it('bootstrap starts the stream once and seeds the initial set', async () => {
    await bootstrapAdmin(['u1', 'u2']);
    expect(mockedStartPresence).toHaveBeenCalledOnce();
    expect(typeof transitionHandler()).toBe('function');
    // Phase 2 pulls the snapshot so the dots exist before any transition.
    expect(api.apiFetchUsersOnline).toHaveBeenCalledOnce();
    expect(useTicketStore.getState().onlineUserIds).toEqual(['u1', 'u2']);
  });

  it('does not start the stream when the session cannot be verified', async () => {
    await setConnected(true);
    vi.mocked(api.apiMe).mockRejectedValue(new Error('401'));
    await useTicketStore.getState().bootstrap();
    expect(mockedStartPresence).not.toHaveBeenCalled();
  });

  it('does not open a second stream on a repeated bootstrap', async () => {
    await bootstrapAdmin();
    await useTicketStore.getState().bootstrap();
    expect(mockedStartPresence).toHaveBeenCalledOnce();
  });

  it('logout disposes the stream and wipes the set', async () => {
    await bootstrapAdmin(['u1', 'u2']);
    useTicketStore.getState().logout();
    expect(disposeStream).toHaveBeenCalledOnce();
    expect(useTicketStore.getState().onlineUserIds).toEqual([]);
    expect(useTicketStore.getState().sessionReady).toBe(false);
  });
});

describe('transition policy', () => {
  it('adds on online and removes on offline', async () => {
    await bootstrapAdmin(['u1']);
    const handle = transitionHandler();

    handle({ userId: 'u2', online: true, at: '2026-12-11T00:00:00.000Z' });
    expect(useTicketStore.getState().onlineUserIds).toContain('u2');

    handle({ userId: 'u1', online: false, at: '2026-12-11T00:00:01.000Z' });
    expect(useTicketStore.getState().onlineUserIds).toEqual(['u2']);
  });

  it('is idempotent in both directions', async () => {
    await bootstrapAdmin([]);
    const handle = transitionHandler();

    // A redelivered online transition (server retry, double subscription)
    // must not duplicate the membership.
    handle({ userId: 'u1', online: true, at: '2026-12-11T00:00:00.000Z' });
    handle({ userId: 'u1', online: true, at: '2026-12-11T00:00:00.000Z' });
    expect(useTicketStore.getState().onlineUserIds).toEqual(['u1']);

    // An offline transition for a user who is not held is a no-op, and a
    // second offline for the same user stays a no-op.
    handle({ userId: 'ghost', online: false, at: '2026-12-11T00:00:01.000Z' });
    handle({ userId: 'u1', online: false, at: '2026-12-11T00:00:02.000Z' });
    handle({ userId: 'u1', online: false, at: '2026-12-11T00:00:03.000Z' });
    expect(useTicketStore.getState().onlineUserIds).toEqual([]);
  });

  it('ignores transitions once the session is gone', async () => {
    await bootstrapAdmin(['u1']);
    const handle = transitionHandler();
    await setConnected(false);
    useTicketStore.setState({ sessionReady: false });

    handle({ userId: 'u2', online: true, at: '2026-12-11T00:00:00.000Z' });
    handle({ userId: 'u1', online: false, at: '2026-12-11T00:00:01.000Z' });
    expect(useTicketStore.getState().onlineUserIds).toEqual(['u1']);
  });
});

describe('snapshot fetch', () => {
  it('replaces the set on a repeated refreshPresence (server is authoritative)', async () => {
    await bootstrapAdmin(['u1', 'u2']);
    vi.mocked(api.apiFetchUsersOnline).mockResolvedValue(['u3']);
    await useTicketStore.getState().refreshPresence();
    expect(useTicketStore.getState().onlineUserIds).toEqual(['u3']);
  });

  it('is silent on failure — no toast, previous set kept', async () => {
    await bootstrapAdmin(['u1']);
    vi.mocked(api.apiFetchUsersOnline).mockRejectedValue(new Error('500'));
    await useTicketStore.getState().refreshPresence();
    expect(useTicketStore.getState().onlineUserIds).toEqual(['u1']);
    expect(useTicketStore.getState().toasts).toHaveLength(0);
  });

  it('is a no-op when disconnected', async () => {
    await bootstrapAdmin(['u1']);
    await setConnected(false);
    vi.mocked(api.apiFetchUsersOnline).mockClear();
    await useTicketStore.getState().refreshPresence();
    expect(api.apiFetchUsersOnline).not.toHaveBeenCalled();
    expect(useTicketStore.getState().onlineUserIds).toEqual(['u1']);
  });

  it('does not apply a snapshot that lands after logout', async () => {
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
    vi.mocked(api.apiFetchNotifications).mockResolvedValue({
      items: [],
      nextCursor: null,
      unreadCount: 0,
    });
    let resolveOnline!: (ids: string[]) => void;
    vi.mocked(api.apiFetchUsersOnline).mockReturnValue(
      new Promise<string[]>((resolve) => {
        resolveOnline = resolve;
      }),
    );
    const bootstrapPromise = useTicketStore.getState().bootstrap();
    // Let phase 2 reach the presence fetch, then end the session mid-flight.
    await vi.waitFor(() => {
      expect(api.apiFetchUsersOnline).toHaveBeenCalled();
    });
    useTicketStore.getState().logout();
    resolveOnline(['ghost-user']);
    await bootstrapPromise;
    expect(useTicketStore.getState().onlineUserIds).toEqual([]);
  });
});
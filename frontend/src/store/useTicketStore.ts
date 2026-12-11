import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import i18n from '../i18n';
import type {
  AnalyticsSummary,
  AuditLogEntry,
  EmailMessage,
  EmailTemplate,
  EnterpriseTicket,
  Environment,
  ManagedUser,
  ResponseMacro,
  RoleGrantEntry,
  RoutingRule,
  SettingsSubPage,
  SmtpSettings,
  SubtaskItem,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  Toast,
  UserGrantInfo,
  UserProfile,
  UserUpsertInput,
  ViewKey,
} from '../types/ticketing';
import { AGENTS, CURRENT_USER, SEED_MACROS, SEED_ROUTING_RULES, SEED_TICKETS } from '../data/seed';
import * as api from '../api/modules';
import { getToken } from '../api/client';
import {
  startPresenceEventsStream,
  startTicketEventsStream,
  startUserEventsStream,
  type PresenceEvent,
  type TicketEvent,
} from '../api/realtime';
import type { GqlReferenceValue, ReferenceKind } from '../api/mappers';
import type { AppNotification, SearchHit } from '../api/modules';
import { UNASSIGNED_FILTER } from './filterOptions';
import { resolveTicketForHit } from './searchResults';
import { describeNotificationDetail, TOAST_KEYS, TYPE_TITLE_KEYS } from './notificationMeta';

let idCounter = 1000;
const nextId = (prefix: string) => `${prefix}-${++idCounter}`;

const nowIso = () => new Date().toISOString();

interface TicketFilters {
  globalSearch: string;
  idSubject: string;
  /**
   * V5-16 dropdown filters: '' means "all". Values are frontend enum strings
   * (priority/category/environment), the requester's department, the team, the
   * requester's base, or an assignee agent id (`UNASSIGNED_FILTER` sentinel).
   */
  priority: string;
  category: string;
  environment: string;
  department: string;
  team: string;
  assignee: string;
  base: string;
  statusPills: TicketStatus[] | 'all';
  tagFilters: string[];
}

interface TicketState {
  tickets: EnterpriseTicket[];
  agents: UserProfile[];
  users: ManagedUser[];
  currentUser: UserProfile;
  /**
   * True once the session identity is known — either `login` returned the
   * profile or `bootstrap`'s `me` resolved. Until then the workspace must
   * not render: `currentUser` is the seed demo user at startup, whose
   * missing `permissions` list means "gate nothing", which used to flash
   * every menu and the seed tickets on page refresh before `me` landed.
   */
  sessionReady: boolean;
  macros: ResponseMacro[];
  routingRules: RoutingRule[];
  toasts: Toast[];
  activeView: ViewKey;
  selectedTicketId: string | null;
  createModalOpen: boolean;
  slaAtRiskThresholdMinutes: number;
  pinnedTags: string[];
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  filters: TicketFilters;
  bulkSelection: string[];

  setActiveView: (view: ViewKey) => void;
  selectTicket: (id: string | null) => void;
  setCreateModalOpen: (open: boolean) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setCurrentUser: (user: UserProfile) => void;

  setGlobalSearch: (value: string) => void;
  setColumnFilter: (
    key:
      | 'idSubject'
      | 'priority'
      | 'category'
      | 'environment'
      | 'department'
      | 'team'
      | 'assignee'
      | 'base',
    value: string,
  ) => void;
  /** Resets the queue filter bar's controls (not the header search or tags). */
  clearQueueFilters: () => void;
  setStatusPills: (value: TicketStatus[] | 'all') => void;
  toggleTagFilter: (tag: string) => void;
  addPinnedTag: (tag: string) => void;
  removePinnedTag: (tag: string) => void;

  toggleBulkSelection: (id: string) => void;
  setBulkSelection: (ids: string[]) => void;
  clearBulkSelection: () => void;
  bulkApplyTag: (tag: string) => void;
  bulkAddNote: (note: string) => void;

  /** Loads the org-wide SLA horizon from the API (bootstrap, every session). */
  refreshSystemSettings: () => Promise<void>;
  /** Persists the org-wide SLA horizon (admin-only server-side). */
  saveSlaHorizon: (minutes: number) => Promise<void>;
  tickSla: () => void;

  createTicket: (input: {
    subject: string;
    description: string;
    requesterName: string;
    requesterEmail: string;
    category: TicketCategory;
    priority: TicketPriority;
    environment: Environment;
    affectedAssetId: string;
    tags: string[];
    status?: TicketStatus;
  }) => string;
  quickCreateTicket: (subject: string, status: TicketStatus) => void;

  updateTicketField: <K extends keyof EnterpriseTicket>(id: string, key: K, value: EnterpriseTicket[K], auditNote?: string) => void;
  setTicketStatus: (id: string, status: TicketStatus) => void;
  moveTicketStatus: (id: string, direction: -1 | 1, orderedStatuses: TicketStatus[]) => void;

  addComment: (ticketId: string, body: string, isInternalNote: boolean) => void;
  editComment: (ticketId: string, commentId: string, body: string) => void;

  addSubtask: (ticketId: string, title: string) => void;
  toggleSubtask: (ticketId: string, subtaskId: string) => void;
  removeSubtask: (ticketId: string, subtaskId: string) => void;

  addTagToTicket: (ticketId: string, tag: string) => void;
  removeTagFromTicket: (ticketId: string, tag: string) => void;

  upsertMacro: (macro: Omit<ResponseMacro, 'id'> & { id?: string }) => void;
  deleteMacro: (id: string) => void;
  renderMacro: (macro: ResponseMacro, ticket: EnterpriseTicket | null) => string;

  updateRoutingRule: (id: string, patch: Partial<RoutingRule>) => void;

  // ---- User management (v2 #10) ----
  refreshUsers: () => Promise<void>;
  createUser: (input: UserUpsertInput & { password: string }) => Promise<void>;
  updateUser: (id: string, patch: UserUpsertInput) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;

  // ---- Profile (v2 #11) ----
  changeMyPassword: (currentPassword: string, newPassword: string) => Promise<void>;

  // ---- Email notifications (v2 #9) ----
  smtpSettings: SmtpSettings | null;
  emailTemplates: EmailTemplate[];
  emailOutbox: EmailMessage[];
  refreshEmailSettings: () => Promise<void>;
  saveSmtpSettings: (input: {
    host?: string;
    port?: number;
    secure?: boolean;
    user?: string;
    password?: string;
    fromEmail?: string;
    fromName?: string;
  }) => Promise<void>;
  saveEmailTemplate: (
    id: string,
    patch: { subject?: string; body?: string; enabled?: boolean },
  ) => Promise<void>;
  refreshEmailOutbox: () => Promise<void>;

  // ---- Settings page (v2 #16) ----
  permissionKeys: string[];
  roleGrants: RoleGrantEntry[];
  userGrantOverview: UserGrantInfo[];
  refreshPermissions: () => Promise<void>;
  grantPermission: (userId: string, permissionKey: string) => Promise<void>;
  revokePermission: (userId: string, permissionKey: string) => Promise<void>;
  /** Active Settings sub-page; in the store since V5-17 so search results can deep-link. */
  settingsSubPage: SettingsSubPage;
  setSettingsSubPage: (sub: SettingsSubPage) => void;

  // ---- Analytics dashboard (v2 #15b) ----
  analytics: AnalyticsSummary | null;
  analyticsLoading: boolean;
  refreshAnalytics: (rangeDays?: number) => Promise<void>;

  // ---- Reference data CRUD (v3 V3-4) ----
  referenceValues: GqlReferenceValue[];
  refreshReferenceValues: () => Promise<void>;
  createReferenceValue: (input: {
    kind: ReferenceKind;
    key: string;
    label?: string;
    sortOrder?: number;
  }) => Promise<void>;
  updateReferenceValue: (
    id: string,
    patch: { label?: string; sortOrder?: number; active?: boolean },
  ) => Promise<void>;
  archiveReferenceValue: (id: string) => Promise<void>;
  restoreReferenceValue: (id: string) => Promise<void>;

  // ---- Full-text search (v3 V3-5) ----
  searchResults: SearchHit[] | null;
  searchLoading: boolean;
  /**
   * User-management row to highlight after opening a user search result
   * (V5-17). Cleared by any view change and by logout — it is a one-shot
   * "you arrived here because of this hit" affordance, not persistent state.
   */
  highlightUserId: string | null;
  /** Navigate to whatever a search result points at (V5-17 results panel). */
  openSearchResult: (hit: SearchHit) => void;

  // ---- Loading indicator (v2 #13) ----
  /** True while any API request is in flight; drives the top progress line. */
  busy: boolean;
  /** First ticket load is in progress (drives the queue skeleton). */
  ticketsLoading: boolean;
  /** Set once the API has answered for the queue; never reset in-session. */
  ticketsLoaded: boolean;
  runSearch: (query: string) => Promise<void>;
  clearSearch: () => void;
  reindexSearch: () => Promise<void>;

  // ---- In-app notifications (TODO_V6 #V6-3) ----
  /** Newest first; page 1 at boot, grown by the history page's lazy loads,
   *  and unshifted live by the `userEvents` stream. Capped client-side. */
  notifications: AppNotification[];
  /** Server-side unread total — the badge is never derived from the list. */
  notificationsUnread: number;
  /** Keyset cursor for the next (older) page; null when exhausted. */
  notificationsCursor: string | null;
  notificationsLoading: boolean;
  refreshNotifications: () => Promise<void>;
  loadMoreNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  openNotification: (id: string) => void;

  // ---- Presence (TODO_V6 #V6-4) ----
  /** User IDs with at least one live connection. Seeded from the
   *  `usersOnline` query at bootstrap, then kept current by the
   *  `presenceEvents` stream. Membership only — the server reference-counts
   *  connections, so a transition arrives once per user (first connection /
   *  last close), never once per tab. */
  onlineUserIds: string[];
  refreshPresence: () => Promise<void>;

  pushToast: (message: string, tone?: Toast['tone']) => void;
  dismissToast: (id: string) => void;

  // ---- API-backed actions (no-op locally when no API token is present) ----
  apiConnected: () => boolean;
  bootstrap: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  refreshTickets: () => Promise<void>;
  refreshMacros: () => Promise<void>;
  refreshRoutingRules: () => Promise<void>;
  refreshAgents: () => Promise<void>;
  apiCreateTicket: (input: Parameters<TicketState['createTicket']>[0]) => Promise<string>;
  apiUpdateTicketField: (id: string, key: keyof EnterpriseTicket, value: unknown, auditNote?: string) => Promise<void>;
  apiSetTicketStatus: (id: string, status: TicketStatus) => Promise<void>;
  apiAddComment: (ticketId: string, body: string, isInternalNote: boolean) => Promise<void>;
  apiEditComment: (ticketId: string, commentId: string, body: string) => Promise<void>;
  apiAddSubtask: (ticketId: string, title: string) => Promise<void>;
  apiToggleSubtask: (ticketId: string, subtaskId: string) => Promise<void>;
  apiRemoveSubtask: (ticketId: string, subtaskId: string) => Promise<void>;
  apiUpsertMacro: (macro: Omit<ResponseMacro, 'id'> & { id?: string }) => Promise<void>;
  apiDeleteMacro: (id: string) => Promise<void>;
  apiUpdateRoutingRule: (id: string, patch: Partial<RoutingRule>) => Promise<void>;
  apiCreateUser: (input: UserUpsertInput & { password: string }) => Promise<void>;
  apiUpdateUser: (id: string, patch: UserUpsertInput) => Promise<void>;
  apiDeleteUser: (id: string) => Promise<void>;
}

const STATUS_ORDER: TicketStatus[] = ['open', 'in_progress', 'pending_customer', 'escalated', 'resolved', 'closed'];

const audit = (ticket: EnterpriseTicket, actorName: string, actionSummary: string) => {
  const entry: AuditLogEntry = { id: nextId('al'), timestamp: nowIso(), actorName, actionSummary };
  ticket.auditLogs.push(entry);
  ticket.updatedAt = nowIso();
};

/**
 * Error reporter for API-delegated actions (v2 #7 data persistence):
 * mutations that run against the API surface failures as toasts instead
 * of failing silently.
 */
const apiFail =
  (get: () => TicketState, what: string) =>
  (err: unknown) =>
    get().pushToast(
      `${what} failed: ${err instanceof Error ? err.message : 'unknown error'}`,
      'error',
    );

/**
 * Resolves the server-side UUID for API mutations. Backend tickets carry the
 * display number (INC-####) as their frontend id and the UUID in `serverId`;
 * locally created tickets use the display id directly (offline mode).
 */
function serverIdOf(id: string): string {
  return useTicketStore.getState().tickets.find((t) => t.id === id)?.serverId ?? id;
}

/** Monotonic id for analytics requests so out-of-order responses are dropped. */
let analyticsRequestId = 0;

/**
 * In-flight request counter backing `busy` (TODO_V2 #13).
 *
 * A boolean per action would not work: the app fires several refreshes at once
 * during bootstrap, and the last one to finish must not clear the indicator
 * while others are still running. Counting, and decrementing in `finally`,
 * makes the indicator self-correcting — including when a request rejects.
 */
let inflight = 0;

/** Runs a request while `busy` reflects whether any are outstanding. */
async function trackBusy<T>(fn: () => Promise<T>): Promise<T> {
  inflight += 1;
  useTicketStore.setState((s) => {
    s.busy = true;
  });
  try {
    return await fn();
  } finally {
    inflight -= 1;
    if (inflight === 0) {
      useTicketStore.setState((s) => {
        s.busy = false;
      });
    }
  }
}

// ---- Real-time ticket sync (TODO_V6 #V6-2) ----
//
// The stream (V6-1) is row-scoped server-side: every event this client
// receives is for a ticket the caller may see, so no re-scoping happens
// here — but a targeted refetch that comes back empty (deleted, or scope
// changed underneath us) must not leave a phantom row, and the list refresh
// path reconciles everything anyway.

/** Dispose function of the live stream, or null when not subscribed. */
let stopTicketEvents: (() => void) | null = null;
/** Server IDs of tickets awaiting a targeted refetch (deduped). */
const pendingEventTickets = new Set<string>();
/** Set when list membership may have changed (created/deleted/unknown ticket). */
let listRefreshQueued = false;
let eventFlushTimer: ReturnType<typeof setTimeout> | null = null;
/**
 * Debounce for event-driven refreshes. A burst (bulk tag, macro applied to
 * several tickets, a queue-wide status change) collapses into one list
 * refresh or one refetch per ticket instead of one request per event.
 */
const EVENT_FLUSH_DELAY_MS = 250;

function flushTicketEvents(): void {
  eventFlushTimer = null;
  const state = useTicketStore.getState();
  // The session may have ended between the event and the flush.
  if (!state.apiConnected() || !state.sessionReady) return;

  const refreshList = listRefreshQueued;
  const ids = [...pendingEventTickets];
  pendingEventTickets.clear();
  listRefreshQueued = false;

  if (refreshList) {
    void state.refreshTickets().catch(() => undefined);
    return;
  }

  for (const serverId of ids) {
    if (!state.tickets.some((t) => t.serverId === serverId)) {
      // We received an event for a ticket we do not hold — the list is
      // stale; one refresh reconciles it.
      void state.refreshTickets().catch(() => undefined);
      continue;
    }
    // Targeted refetch, deliberately NOT tracked by `busy`: live sync must
    // be invisible — no progress line, no skeleton, the row simply updates.
    void api
      .apiFetchTicket(serverId)
      .then((fresh) => {
        if (!useTicketStore.getState().apiConnected()) return; // session ended mid-flight
        useTicketStore.setState((s) => {
          const idx = s.tickets.findIndex((t) => t.serverId === serverId);
          if (idx >= 0) s.tickets[idx] = fresh;
        });
      })
      .catch(() => {
        // Keep the current row; the next list refresh reconciles. A failed
        // fetch is not evidence the ticket vanished.
      });
  }
}

function handleTicketEvent(event: TicketEvent): void {
  if (event.type === 'ticket.created' || event.type === 'ticket.deleted') {
    listRefreshQueued = true;
  } else {
    const known = useTicketStore
      .getState()
      .tickets.some((t) => t.serverId === event.ticketId || (event.ticketNumber != null && t.id === event.ticketNumber));
    if (known) pendingEventTickets.add(event.ticketId);
    else listRefreshQueued = true;
  }
  if (eventFlushTimer == null) {
    eventFlushTimer = setTimeout(flushTicketEvents, EVENT_FLUSH_DELAY_MS);
  }
}

/** Subscribes to the event stream; safe to call repeatedly (idempotent). */
function startTicketEvents(): void {
  if (stopTicketEvents || !useTicketStore.getState().apiConnected()) return;
  // The reconnect hook (V6-5) reconciles whatever the outage missed.
  stopTicketEvents = startTicketEventsStream(handleTicketEvent, scheduleReconcile);
}

/** Ends the stream and drops anything queued — called by logout. */
function stopTicketEventsStream(): void {
  if (eventFlushTimer != null) {
    clearTimeout(eventFlushTimer);
    eventFlushTimer = null;
  }
  pendingEventTickets.clear();
  listRefreshQueued = false;
  stopTicketEvents?.();
  stopTicketEvents = null;
}

// ---- Real-time notifications (TODO_V6 #V6-3) ----
//
// Unlike ticket events — which reconcile rows through a debounced refetch —
// a notification arrives as a complete snapshot: it is prepended to the
// list, counted against the badge, and toasted. No refetch, no debounce:
// the stream is scoped to the caller server-side and each push is already
// the final state of one row.

/** Dispose function of the live notification stream, or null when not subscribed. */
let stopUserEvents: (() => void) | null = null;
/**
 * Client-side cap on the held list, mirroring the server's per-user pool
 * cap. The bell only previews the newest few and the history page
 * lazy-loads, so the cap only guards against an unbounded session.
 */
const NOTIFICATION_LIST_CAP = 200;

function notificationToastMessage(notification: AppNotification): string {
  const ticketLabel =
    notification.ticketNumber ??
    notification.subject ??
    i18n.t(TYPE_TITLE_KEYS[notification.type]);
  return i18n.t(TOAST_KEYS[notification.type], {
    ticket: ticketLabel,
    subject: notification.subject ?? '',
    detail: describeNotificationDetail(i18n.t, notification) ?? '',
  });
}

/** Handles one pushed notification: prepend, badge, toast. */
function handleUserNotification(notification: AppNotification): void {
  const state = useTicketStore.getState();
  // Same session guards as the ticket-event flush: a push that lands after
  // logout (the socket is being disposed) must not touch the wiped state.
  if (!state.apiConnected() || !state.sessionReady) return;
  // Replay guard: a row already held (server retry, double subscription)
  // is ignored entirely — no duplicate row, no double badge, no second toast.
  if (state.notifications.some((n) => n.id === notification.id)) return;
  useTicketStore.setState((s) => {
    s.notifications.unshift(notification);
    if (s.notifications.length > NOTIFICATION_LIST_CAP) {
      s.notifications.length = NOTIFICATION_LIST_CAP;
    }
    if (!notification.read) s.notificationsUnread += 1;
  });
  state.pushToast(
    notificationToastMessage(notification),
    notification.type === 'RESOLVED' ? 'success' : 'info',
  );
}

/** Subscribes to the notification stream; safe to call repeatedly (idempotent). */
function startUserEvents(): void {
  if (stopUserEvents || !useTicketStore.getState().apiConnected()) return;
  stopUserEvents = startUserEventsStream(handleUserNotification, scheduleReconcile);
}

/** Ends the notification stream — called by logout. */
function stopUserEventsStream(): void {
  stopUserEvents?.();
  stopUserEvents = null;
}

// ---- Presence (TODO_V6 #V6-4) ----
//
// Presence is membership-only state: a user is online while at least one of
// their sessions holds a live socket. The initial set comes from the
// `usersOnline` query at bootstrap; from then on the `presenceEvents` stream
// applies single-user transitions. The server reference-counts connections,
// so an event only ever arrives when a user's *first* connection opens or
// their *last* one closes — the client never has to dedupe tabs.

/** Dispose function of the live presence stream, or null when not subscribed. */
let stopPresenceEvents: (() => void) | null = null;

/** Applies one presence transition: add on `online`, remove on `offline`. */
function handlePresenceEvent(event: PresenceEvent): void {
  const state = useTicketStore.getState();
  // Same session guards as the other two handlers: a transition that lands
  // after logout (the socket is being disposed) must not touch wiped state.
  if (!state.apiConnected() || !state.sessionReady) return;
  useTicketStore.setState((s) => {
    const idx = s.onlineUserIds.indexOf(event.userId);
    if (event.online) {
      if (idx < 0) s.onlineUserIds.push(event.userId);
    } else if (idx >= 0) {
      s.onlineUserIds.splice(idx, 1);
    }
  });
}

/** Subscribes to the presence stream; safe to call repeatedly (idempotent). */
function startPresenceEvents(): void {
  if (stopPresenceEvents || !useTicketStore.getState().apiConnected()) return;
  stopPresenceEvents = startPresenceEventsStream(handlePresenceEvent, scheduleReconcile);
}

/** Ends the presence stream — called by logout. */
function stopPresenceEventsStream(): void {
  stopPresenceEvents?.();
  stopPresenceEvents = null;
}

// ---- Reconnect reconciliation (TODO_V6 #V6-5) ----
//
// graphql-ws reconnects on its own (policy tuned in `src/api/realtime.ts`)
// and re-subscribes automatically, but events emitted while the socket was
// down are not replayed. The transport reports each reconnection episode
// through the `onReconnected` hook; this turns those into one catch-up
// refetch of the surfaces the events touch. The three streams reconnect
// independently, so the call is debounced — one flap costs one pass.
//
// Analytics is deliberately not refetched: its range selector lives in
// component-local state and a blind `refreshAnalytics()` would reset the
// user's chosen range. The dashboard catches up on the next range switch,
// view change or manual refresh.

/** Pending reconcile timer, or null when none is scheduled. */
let reconcileTimer: ReturnType<typeof setTimeout> | null = null;
/**
 * Debounce for reconnect catch-up. Long enough to collapse the three
 * streams' independent reconnects into one pass, short enough that the
 * refetch feels immediate.
 */
const RECONCILE_DELAY_MS = 750;

/**
 * Schedules one reconciliation pass after a reconnection. Silent by design,
 * the same policy as the event-driven refreshes: no toasts, and the list
 * refresh keeps the current rows on screen while it runs (the open drawer
 * reads the same store, so it is reconciled by the list refetch too).
 */
function scheduleReconcile(): void {
  const state = useTicketStore.getState();
  // The session may have ended between the reconnect and the call — and a
  // stale pass must never repopulate wiped state.
  if (!state.apiConnected() || !state.sessionReady) return;
  if (reconcileTimer != null) return; // one pass already pending
  reconcileTimer = setTimeout(() => {
    reconcileTimer = null;
    const s = useTicketStore.getState();
    // The session may have ended while the debounce was pending.
    if (!s.apiConnected() || !s.sessionReady) return;
    void s.refreshTickets().catch(() => undefined);
    void s.refreshNotifications().catch(() => undefined);
    void s.refreshPresence().catch(() => undefined);
  }, RECONCILE_DELAY_MS);
}

/** Drops a pending reconcile — called by logout. */
function clearReconcileTimer(): void {
  if (reconcileTimer != null) {
    clearTimeout(reconcileTimer);
    reconcileTimer = null;
  }
}

export const useTicketStore = create<TicketState>()(
  immer((set, get) => ({
    tickets: SEED_TICKETS,
    agents: AGENTS,
    users: [],
    currentUser: CURRENT_USER,
    sessionReady: false,
    macros: SEED_MACROS,
    routingRules: SEED_ROUTING_RULES,
    smtpSettings: null,
    emailTemplates: [],
    emailOutbox: [],
    permissionKeys: [],
    roleGrants: [],
    userGrantOverview: [],
    referenceValues: [],
    settingsSubPage: 'general',
    searchResults: null,
    searchLoading: false,
    highlightUserId: null,
    busy: false,
    ticketsLoading: false,
    ticketsLoaded: false,
    analytics: null,
    analyticsLoading: false,
    notifications: [],
    notificationsUnread: 0,
    notificationsCursor: null,
    notificationsLoading: false,
    onlineUserIds: [],
    toasts: [],
    activeView: 'all',
    selectedTicketId: null,
    createModalOpen: false,
    slaAtRiskThresholdMinutes: 30,
    pinnedTags: ['p1', 'outage', 'sla-breach'],
    sidebarCollapsed: false,
    mobileSidebarOpen: false,
    filters: {
      globalSearch: '',
      idSubject: '',
      priority: '',
      category: '',
      environment: '',
      department: '',
      team: '',
      assignee: '',
      base: '',
      statusPills: 'all',
      tagFilters: [],
    },
    bulkSelection: [],

    // Any view change drops the one-shot user-row highlight (V5-17): search
    // results set it *after* calling setActiveView, so the order here is
    // deliberate — navigating anywhere else must not leave a stale ring.
    setActiveView: (view) => set((s) => {
      s.activeView = view;
      s.highlightUserId = null;
    }),
    setSettingsSubPage: (sub) => set((s) => { s.settingsSubPage = sub; }),
    selectTicket: (id) => set((s) => { s.selectedTicketId = id; }),
    setCreateModalOpen: (open) => set((s) => { s.createModalOpen = open; }),
    setSidebarCollapsed: (collapsed) => set((s) => { s.sidebarCollapsed = collapsed; }),
    setMobileSidebarOpen: (open) => set((s) => { s.mobileSidebarOpen = open; }),
    setCurrentUser: (user) => set((s) => { s.currentUser = user; }),

    setGlobalSearch: (value) => set((s) => { s.filters.globalSearch = value; }),
    setColumnFilter: (key, value) => set((s) => { s.filters[key] = value; }),
    clearQueueFilters: () =>
      set((s) => {
        const keys = [
          'idSubject',
          'priority',
          'category',
          'environment',
          'department',
          'team',
          'assignee',
          'base',
        ] as const;
        for (const key of keys) s.filters[key] = '';
        s.filters.statusPills = 'all';
      }),
    setStatusPills: (value) => set((s) => { s.filters.statusPills = value; }),
    toggleTagFilter: (tag) =>
      set((s) => {
        const idx = s.filters.tagFilters.indexOf(tag);
        if (idx >= 0) s.filters.tagFilters.splice(idx, 1);
        else s.filters.tagFilters.push(tag);
      }),
    addPinnedTag: (tag) =>
      set((s) => {
        const clean = tag.trim().toLowerCase();
        if (clean && !s.pinnedTags.includes(clean)) s.pinnedTags.push(clean);
      }),
    removePinnedTag: (tag) =>
      set((s) => {
        s.pinnedTags = s.pinnedTags.filter((t) => t !== tag);
        s.filters.tagFilters = s.filters.tagFilters.filter((t) => t !== tag);
      }),

    toggleBulkSelection: (id) =>
      set((s) => {
        const idx = s.bulkSelection.indexOf(id);
        if (idx >= 0) s.bulkSelection.splice(idx, 1);
        else s.bulkSelection.push(id);
      }),
    setBulkSelection: (ids) => set((s) => { s.bulkSelection = ids; }),
    clearBulkSelection: () => set((s) => { s.bulkSelection = []; }),
    bulkApplyTag: (tag) => {
      const clean = tag.trim().toLowerCase();
      if (!clean) return;
      if (get().apiConnected()) {
        const ids = [...get().bulkSelection];
        void (async () => {
          let applied = 0;
          try {
            for (const id of ids) {
              const t = get().tickets.find((x) => x.id === id);
              if (!t || t.tags.includes(clean)) continue;
              await api.apiUpdateTicket(serverIdOf(id), { tags: [...t.tags, clean] });
              applied += 1;
            }
          } finally {
            // Refresh even on partial failure so the UI matches the server.
            await get().refreshTickets().catch(() => undefined);
          }
          get().pushToast(i18n.t('store.tagApplied', { tag: clean, count: applied }), 'success');
        })().catch(apiFail(get, 'Bulk tag'));
        return;
      }
      set((s) => {
        s.tickets.forEach((t) => {
          if (s.bulkSelection.includes(t.id) && !t.tags.includes(clean)) {
            t.tags.push(clean);
            audit(t, s.currentUser.name, `Bulk tag "${clean}" applied`);
          }
        });
        get().pushToast(i18n.t('store.tagApplied', { tag: clean, count: s.bulkSelection.length }), 'success');
      });
    },
    bulkAddNote: (note) => {
      const clean = note.trim();
      if (!clean) return;
      if (get().apiConnected()) {
        const ids = [...get().bulkSelection];
        void (async () => {
          let added = 0;
          try {
            for (const id of ids) {
              await api.apiAddComment(serverIdOf(id), clean, true);
              added += 1;
            }
          } finally {
            await get().refreshTickets().catch(() => undefined);
          }
          get().pushToast(i18n.t('store.noteAdded', { count: added }), 'success');
        })().catch(apiFail(get, 'Bulk note'));
        return;
      }
      set((s) => {
        s.tickets.forEach((t) => {
          if (s.bulkSelection.includes(t.id)) {
            t.comments.push({
              id: nextId('cm'),
              ticketId: t.id,
              authorId: s.currentUser.id,
              authorName: s.currentUser.name,
              authorRole: 'Agent',
              isInternalNote: true,
              body: clean,
              createdAt: nowIso(),
            });
            audit(t, s.currentUser.name, 'Bulk internal note added');
          }
        });
        get().pushToast(i18n.t('store.noteAdded', { count: s.bulkSelection.length }), 'success');
      });
    },

    refreshSystemSettings: async () => {
      try {
        const settings = await api.apiFetchSystemSettings();
        set((s) => {
          s.slaAtRiskThresholdMinutes = settings.slaAtRiskThresholdMinutes;
        });
      } catch {
        // The horizon is policy chrome: a failed fetch keeps the current
        // value instead of breaking bootstrap for everyone.
      }
    },
    saveSlaHorizon: async (minutes) => {
      if (get().apiConnected()) {
        try {
          const settings = await api.apiUpdateSystemSettings(minutes);
          set((s) => {
            s.slaAtRiskThresholdMinutes = settings.slaAtRiskThresholdMinutes;
          });
          get().pushToast(i18n.t('store.slaHorizonSaved'), 'success');
        } catch (err) {
          apiFail(get, 'Save SLA horizon')(err);
        }
        return;
      }
      // Offline demo mode: keep the old sanitization so the KPI bar and the
      // breach-risk view stay usable without a session.
      set((s) => {
        s.slaAtRiskThresholdMinutes = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 30;
      });
    },
    tickSla: () =>
      set((s) => {
        s.tickets.forEach((t) => {
          if (t.status !== 'resolved' && t.status !== 'closed') {
            t.slaRemainingMinutes -= 1;
          }
        });
      }),

    createTicket: (input) => {
      // Persisted path (v2 #7): when connected, the ticket is created in the
      // database and the queue refreshes from the server.
      if (get().apiConnected()) {
        void get().apiCreateTicket(input).catch(apiFail(get, 'Create ticket'));
        return '';
      }
      const maxNum = get().tickets.reduce((max, t) => {
        const n = parseInt(t.id.replace(/\D/g, ''), 10);
        return Number.isFinite(n) ? Math.max(max, n) : max;
      }, 4100);
      const id = `INC-${maxNum + 1}`;
      const rule = get().routingRules.find((r) => r.category === input.category);
      const initials = input.requesterName
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
      const requester: UserProfile = {
        id: nextId('usr'),
        name: input.requesterName,
        email: input.requesterEmail,
        role: 'requester',
        department: 'Unspecified',
        avatarInitials: initials || '??',
        onlineStatus: 'online',
      };
      const ticket: EnterpriseTicket = {
        id,
        subject: input.subject,
        description: input.description,
        status: input.status ?? 'open',
        priority: input.priority,
        category: input.category,
        requester,
        assigneeId: rule?.assigneeId ?? null,
        assignedTeam: rule?.team ?? 'Platform SRE',
        environment: input.environment,
        affectedAssetId: input.affectedAssetId,
        slaTargetMinutes: rule?.slaTargetMinutes ?? 240,
        slaRemainingMinutes: rule?.slaTargetMinutes ?? 240,
        tags: input.tags,
        subtasks: [],
        comments: [],
        auditLogs: [],
        resolutionNotes: '',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      ticket.auditLogs.push({ id: nextId('al'), timestamp: nowIso(), actorName: get().currentUser.name, actionSummary: 'Ticket created' });
      set((s) => { s.tickets.unshift(ticket); });
      get().pushToast(i18n.t('store.created', { id }), 'success');
      return id;
    },
    quickCreateTicket: (subject, status) => {
      if (get().apiConnected()) {
        void (async () => {
          const id = await get().apiCreateTicket({
            subject,
            description: 'Quick-created from Kanban board.',
            requesterName: get().currentUser.name,
            requesterEmail: get().currentUser.email,
            category: 'Infrastructure & Cloud',
            priority: 'medium',
            environment: 'Production',
            affectedAssetId: 'UNASSIGNED',
            tags: [],
          });
          if (id) await get().apiUpdateTicketField(id, 'status', status);
        })().catch(apiFail(get, 'Quick create'));
        return;
      }
      const id = get().createTicket({
        subject,
        description: 'Quick-created from Kanban board.',
        requesterName: get().currentUser.name,
        requesterEmail: get().currentUser.email,
        category: 'Infrastructure & Cloud',
        priority: 'medium',
        environment: 'Production',
        affectedAssetId: 'UNASSIGNED',
        tags: [],
        status,
      });
      set((s) => {
        const t = s.tickets.find((x) => x.id === id);
        if (t) t.status = status;
      });
    },

    updateTicketField: (id, key, value, auditNote) => {
      if (get().apiConnected()) {
        void get()
          .apiUpdateTicketField(id, key, value, auditNote)
          .catch(apiFail(get, 'Update ticket'));
        return;
      }
      set((s) => {
        const t = s.tickets.find((x) => x.id === id);
        if (!t) return;
        (t as Record<string, unknown>)[key as string] = value;
        audit(t, s.currentUser.name, auditNote ?? `Updated ${String(key)}`);
      });
    },
    setTicketStatus: (id, status) => {
      if (get().apiConnected()) {
        void get().apiSetTicketStatus(id, status).catch(apiFail(get, 'Status change'));
        return;
      }
      set((s) => {
        const t = s.tickets.find((x) => x.id === id);
        if (!t || t.status === status) return;
        const from = t.status;
        t.status = status;
        audit(t, s.currentUser.name, `Status changed ${from} → ${status}`);
      });
    },
    moveTicketStatus: (id, direction, orderedStatuses) => {
      const t = get().tickets.find((x) => x.id === id);
      if (!t) return;
      const order = orderedStatuses.length ? orderedStatuses : STATUS_ORDER;
      const idx = order.indexOf(t.status);
      const nextIdx = idx + direction;
      if (idx < 0 || nextIdx < 0 || nextIdx >= order.length) return;
      if (get().apiConnected()) {
        void get()
          .apiSetTicketStatus(id, order[nextIdx])
          .catch(apiFail(get, 'Status change'));
        return;
      }
      set((s) => {
        const tk = s.tickets.find((x) => x.id === id);
        if (!tk) return;
        const from = tk.status;
        tk.status = order[nextIdx];
        audit(tk, s.currentUser.name, `Status changed ${from} → ${tk.status}`);
      });
    },

    addComment: (ticketId, body, isInternalNote) => {
      if (!body.trim()) return;
      if (get().apiConnected()) {
        void get()
          .apiAddComment(ticketId, body, isInternalNote)
          .catch(apiFail(get, 'Add comment'));
        return;
      }
      set((s) => {
        const t = s.tickets.find((x) => x.id === ticketId);
        if (!t) return;
        t.comments.push({
          id: nextId('cm'),
          ticketId,
          authorId: s.currentUser.id,
          authorName: s.currentUser.name,
          authorRole: s.currentUser.role === 'agent' ? 'Agent' : s.currentUser.role,
          isInternalNote,
          body: body.trim(),
          createdAt: nowIso(),
        });
        audit(t, s.currentUser.name, isInternalNote ? 'Internal note added' : 'Public reply sent');
      });
    },
    editComment: (ticketId, commentId, body) => {
      if (get().apiConnected()) {
        void get()
          .apiEditComment(ticketId, commentId, body)
          .catch(apiFail(get, 'Edit comment'));
        return;
      }
      set((s) => {
        const t = s.tickets.find((x) => x.id === ticketId);
        if (!t) return;
        const c = t.comments.find((x) => x.id === commentId);
        if (!c) return;
        c.body = body;
        c.editedAt = nowIso();
        audit(t, s.currentUser.name, 'Comment edited');
      });
    },

    addSubtask: (ticketId, title) => {
      if (!title.trim()) return;
      if (get().apiConnected()) {
        void get().apiAddSubtask(ticketId, title).catch(apiFail(get, 'Add subtask'));
        return;
      }
      set((s) => {
        const t = s.tickets.find((x) => x.id === ticketId);
        if (!t) return;
        const item: SubtaskItem = { id: nextId('st'), title: title.trim(), completed: false, assigneeName: s.currentUser.name };
        t.subtasks.push(item);
        audit(t, s.currentUser.name, `Subtask added: ${title.trim()}`);
      });
    },
    toggleSubtask: (ticketId, subtaskId) => {
      if (get().apiConnected()) {
        void get()
          .apiToggleSubtask(ticketId, subtaskId)
          .catch(apiFail(get, 'Toggle subtask'));
        return;
      }
      set((s) => {
        const t = s.tickets.find((x) => x.id === ticketId);
        if (!t) return;
        const st = t.subtasks.find((x) => x.id === subtaskId);
        if (!st) return;
        st.completed = !st.completed;
        audit(t, s.currentUser.name, `Subtask ${st.completed ? 'completed' : 'reopened'}: ${st.title}`);
      });
    },
    removeSubtask: (ticketId, subtaskId) => {
      if (get().apiConnected()) {
        void get()
          .apiRemoveSubtask(ticketId, subtaskId)
          .catch(apiFail(get, 'Remove subtask'));
        return;
      }
      set((s) => {
        const t = s.tickets.find((x) => x.id === ticketId);
        if (!t) return;
        t.subtasks = t.subtasks.filter((x) => x.id !== subtaskId);
        audit(t, s.currentUser.name, 'Subtask removed');
      });
    },

    addTagToTicket: (ticketId, tag) => {
      const clean = tag.trim().toLowerCase();
      if (!clean) return;
      const t = get().tickets.find((x) => x.id === ticketId);
      if (!t) return;
      if (get().apiConnected()) {
        if (t.tags.includes(clean)) return;
        void get()
          .apiUpdateTicketField(ticketId, 'tags', [...t.tags, clean])
          .catch(apiFail(get, 'Add tag'));
        return;
      }
      set((s) => {
        const tk = s.tickets.find((x) => x.id === ticketId);
        if (!tk || tk.tags.includes(clean)) return;
        tk.tags.push(clean);
        audit(tk, s.currentUser.name, `Tag "${clean}" added`);
      });
    },
    removeTagFromTicket: (ticketId, tag) => {
      const t = get().tickets.find((x) => x.id === ticketId);
      if (!t) return;
      if (get().apiConnected()) {
        void get()
          .apiUpdateTicketField(ticketId, 'tags', t.tags.filter((x) => x !== tag))
          .catch(apiFail(get, 'Remove tag'));
        return;
      }
      set((s) => {
        const tk = s.tickets.find((x) => x.id === ticketId);
        if (!tk) return;
        tk.tags = tk.tags.filter((x) => x !== tag);
        audit(tk, s.currentUser.name, `Tag "${tag}" removed`);
      });
    },

    upsertMacro: (macro) => {
      if (get().apiConnected()) {
        void get().apiUpsertMacro(macro).catch(apiFail(get, 'Save macro'));
        return;
      }
      set((s) => {
        if (macro.id) {
          const existing = s.macros.find((m) => m.id === macro.id);
          if (existing) {
            Object.assign(existing, macro);
            return;
          }
        }
        s.macros.push({ ...macro, id: macro.id ?? nextId('mac') });
      });
    },
    deleteMacro: (id) => {
      if (get().apiConnected()) {
        void get().apiDeleteMacro(id).catch(apiFail(get, 'Delete macro'));
        return;
      }
      set((s) => {
        s.macros = s.macros.filter((m) => m.id !== id);
      });
    },
    renderMacro: (macro, ticket) => {
      const user = get().currentUser;
      return macro.bodyTemplate
        .replaceAll('{{ticket.id}}', ticket?.id ?? 'INC-0000')
        .replaceAll('{{ticket.subject}}', ticket?.subject ?? 'Ticket subject')
        .replaceAll('{{ticket.asset}}', ticket?.affectedAssetId ?? 'ASSET-000')
        .replaceAll('{{ticket.environment}}', ticket?.environment ?? 'Production')
        .replaceAll('{{ticket.priority}}', ticket?.priority ?? 'high')
        .replaceAll('{{requester.name}}', ticket?.requester.name ?? 'Requester')
        .replaceAll('{{agent.name}}', user.name)
        .replaceAll('{{agent.team}}', user.department);
    },

    updateRoutingRule: (id, patch) => {
      if (get().apiConnected()) {
        void get()
          .apiUpdateRoutingRule(id, patch)
          .catch(apiFail(get, 'Update routing rule'));
        return;
      }
      set((s) => {
        const rule = s.routingRules.find((r) => r.id === id);
        if (!rule) return;
        Object.assign(rule, patch);
      });
    },

    // ---- User management (v2 #10) ----

    createUser: async (input) => {
      if (!get().apiConnected()) {
        throw new Error('User management requires an API connection');
      }
      try {
        await get().apiCreateUser(input);
      } catch (err) {
        get().pushToast(
          `Create user failed: ${err instanceof Error ? err.message : 'unknown error'}`,
          'error',
        );
        throw err;
      }
    },
    updateUser: async (id, patch) => {
      if (!get().apiConnected()) {
        throw new Error('User management requires an API connection');
      }
      try {
        await get().apiUpdateUser(id, patch);
      } catch (err) {
        get().pushToast(
          `Update user failed: ${err instanceof Error ? err.message : 'unknown error'}`,
          'error',
        );
        throw err;
      }
    },
    deleteUser: async (id) => {
      if (!get().apiConnected()) {
        throw new Error('User management requires an API connection');
      }
      try {
        await get().apiDeleteUser(id);
      } catch (err) {
        get().pushToast(
          `Delete user failed: ${err instanceof Error ? err.message : 'unknown error'}`,
          'error',
        );
        throw err;
      }
    },

    changeMyPassword: async (currentPassword, newPassword) => {
      if (!get().apiConnected()) {
        throw new Error('Password changes require an API connection');
      }
      try {
        await api.apiChangeMyPassword(currentPassword, newPassword);
        get().pushToast(i18n.t('store.passwordChanged'), 'success');
      } catch (err) {
        get().pushToast(
          `Password change failed: ${err instanceof Error ? err.message : 'unknown error'}`,
          'error',
        );
        throw err;
      }
    },

    refreshEmailSettings: async () => {
      if (!get().apiConnected()) return;
      const [smtpSettings, emailTemplates] = await Promise.all([
        api.apiFetchSmtpSettings(),
        api.apiFetchEmailTemplates(),
      ]);
      if (!get().apiConnected()) return; // session ended mid-flight
      set((s) => { s.smtpSettings = smtpSettings; s.emailTemplates = emailTemplates; });
    },

    saveSmtpSettings: async (input) => {
      if (!get().apiConnected()) {
        throw new Error('Email settings require an API connection');
      }
      try {
        const smtpSettings = await api.apiUpdateSmtpSettings(input);
        if (get().apiConnected()) set((s) => { s.smtpSettings = smtpSettings; });
        get().pushToast(i18n.t('store.smtpSaved'), 'success');
      } catch (err) {
        get().pushToast(
          `Save SMTP settings failed: ${err instanceof Error ? err.message : 'unknown error'}`,
          'error',
        );
        throw err;
      }
    },

    saveEmailTemplate: async (id, patch) => {
      if (!get().apiConnected()) {
        throw new Error('Template editing requires an API connection');
      }
      try {
        const updated = await api.apiUpdateEmailTemplate(id, patch);
        if (get().apiConnected()) {
          set((s) => {
            const idx = s.emailTemplates.findIndex((t) => t.id === id);
            if (idx >= 0) s.emailTemplates[idx] = updated;
          });
        }
        get().pushToast(i18n.t('store.templateSaved'), 'success');
      } catch (err) {
        get().pushToast(
          `Save template failed: ${err instanceof Error ? err.message : 'unknown error'}`,
          'error',
        );
        throw err;
      }
    },

    refreshEmailOutbox: async () => {
      if (!get().apiConnected()) return;
      const emailOutbox = await trackBusy(() => api.apiFetchEmailOutbox());
      if (!get().apiConnected()) return;
      set((s) => { s.emailOutbox = emailOutbox; });
    },

    refreshPermissions: async () => {
      if (!get().apiConnected()) return;
      const [permissionKeys, roleGrants, userGrantOverview] = await Promise.all([
        api.apiFetchPermissionKeys(),
        api.apiFetchRoleGrants(),
        api.apiFetchUserGrantOverview(),
      ]);
      if (!get().apiConnected()) return; // session ended mid-flight
      set((s) => { s.permissionKeys = permissionKeys; s.roleGrants = roleGrants; s.userGrantOverview = userGrantOverview; });
    },

    grantPermission: async (userId, permissionKey) => {
      if (!get().apiConnected()) {
        throw new Error('Permission changes require an API connection');
      }
      try {
        await api.apiGrantPermission(userId, permissionKey);
        await get().refreshPermissions();
        get().pushToast(i18n.t('store.granted', { permission: permissionKey }), 'success');
      } catch (err) {
        get().pushToast(
          `Grant failed: ${err instanceof Error ? err.message : 'unknown error'}`,
          'error',
        );
        throw err;
      }
    },

    revokePermission: async (userId, permissionKey) => {
      if (!get().apiConnected()) {
        throw new Error('Permission changes require an API connection');
      }
      try {
        await api.apiRevokePermission(userId, permissionKey);
        await get().refreshPermissions();
        get().pushToast(i18n.t('store.revoked', { permission: permissionKey }), 'info');
      } catch (err) {
        get().pushToast(
          `Revoke failed: ${err instanceof Error ? err.message : 'unknown error'}`,
          'error',
        );
        throw err;
      }
    },

    refreshAnalytics: async (rangeDays = 30) => {
      if (!get().apiConnected()) return;
      // Sequencing guard: range switches can resolve out of order; only the
      // latest request may write to the store.
      const requestId = ++analyticsRequestId;
      set((s) => { s.analyticsLoading = true; });
      try {
        const analytics = await trackBusy(() => api.apiFetchAnalytics(rangeDays));
        if (!get().apiConnected()) return; // session ended mid-flight
        if (requestId !== analyticsRequestId) return; // superseded by newer range
        set((s) => { s.analytics = analytics; });
      } catch (err) {
        if (get().apiConnected() && requestId === analyticsRequestId) {
          get().pushToast(
            `Analytics load failed: ${err instanceof Error ? err.message : 'unknown error'}`,
            'error',
          );
        }
      } finally {
        if (get().apiConnected() && requestId === analyticsRequestId) {
          set((s) => { s.analyticsLoading = false; });
        }
      }
    },

    // ---- Reference data CRUD (v3 V3-4) ----

    refreshReferenceValues: async () => {
      if (!get().apiConnected()) return;
      try {
        const referenceValues = await trackBusy(() => api.apiFetchReferenceValues());
        if (!get().apiConnected()) return;
        set((s) => { s.referenceValues = referenceValues; });
      } catch {
        // Non-fatal: UI falls back to built-in constants when empty.
      }
    },

    createReferenceValue: async (input) => {
      if (!get().apiConnected()) {
        throw new Error('Reference data changes require an API connection');
      }
      try {
        const created = await api.apiCreateReferenceValue(input);
        set((s) => { s.referenceValues.push(created); });
        get().pushToast(i18n.t('store.refCreated', { key: created.key }), 'success');
      } catch (err) {
        get().pushToast(
          i18n.t('store.refCreateFailed', { error: err instanceof Error ? err.message : 'unknown error' }),
          'error',
        );
        throw err;
      }
    },

    updateReferenceValue: async (id, patch) => {
      if (!get().apiConnected()) {
        throw new Error('Reference data changes require an API connection');
      }
      try {
        const updated = await api.apiUpdateReferenceValue(id, patch);
        set((s) => {
          const idx = s.referenceValues.findIndex((v) => v.id === id);
          if (idx >= 0) s.referenceValues[idx] = updated;
        });
        get().pushToast(i18n.t('store.refUpdated', { key: updated.key }), 'success');
      } catch (err) {
        get().pushToast(
          i18n.t('store.refUpdateFailed', { error: err instanceof Error ? err.message : 'unknown error' }),
          'error',
        );
        throw err;
      }
    },

    archiveReferenceValue: async (id) => {
      if (!get().apiConnected()) {
        throw new Error('Reference data changes require an API connection');
      }
      try {
        const archived = await api.apiArchiveReferenceValue(id);
        set((s) => {
          const idx = s.referenceValues.findIndex((v) => v.id === id);
          if (idx >= 0) s.referenceValues[idx] = archived;
        });
        get().pushToast(i18n.t('store.refArchived', { key: archived.key }), 'info');
      } catch (err) {
        get().pushToast(
          i18n.t('store.refArchiveFailed', { error: err instanceof Error ? err.message : 'unknown error' }),
          'error',
        );
        throw err;
      }
    },

    restoreReferenceValue: async (id) => {
      if (!get().apiConnected()) {
        throw new Error('Reference data changes require an API connection');
      }
      try {
        const restored = await api.apiRestoreReferenceValue(id);
        set((s) => {
          const idx = s.referenceValues.findIndex((v) => v.id === id);
          if (idx >= 0) s.referenceValues[idx] = restored;
        });
        get().pushToast(i18n.t('store.refRestored', { key: restored.key }), 'success');
      } catch (err) {
        get().pushToast(
          i18n.t('store.refRestoreFailed', { error: err instanceof Error ? err.message : 'unknown error' }),
          'error',
        );
        throw err;
      }
    },

    // ---- Full-text search (v3 V3-5) ----

    runSearch: async (query) => {
      const q = query.trim();
      if (!q || !get().apiConnected()) {
        set((s) => { s.searchResults = null; });
        return;
      }
      set((s) => { s.searchLoading = true; });
      try {
        const results = await trackBusy(() => api.apiSearch(q));
        if (!get().apiConnected()) return;
        // null = ES unavailable/error → keep null so the UI stays on DB filter
        set((s) => { s.searchResults = results; });
      } finally {
        if (get().apiConnected()) set((s) => { s.searchLoading = false; });
      }
    },

    clearSearch: () =>
      set((s) => { s.searchResults = null; }),

    /**
     * Navigate to whatever a search result points at (V5-17 results panel).
     * The server already scoped hits to the caller's effective permissions
     * (SEARCH_TYPE_PERMISSIONS), so there is no client-side re-gating here —
     * a group only exists in the panel if the caller may see its doc type.
     */
    openSearchResult: (hit) => {
      const s = get();
      switch (hit.type) {
        case 'ticket':
        case 'audit': {
          // Both doc types point at a ticket (audit docs carry ticketId and
          // the ticket number as ref). Resolve through the same rule the
          // panel uses for display, so a hit can never "open" nothing.
          const ticket = resolveTicketForHit(hit, s.tickets);
          if (ticket) s.selectTicket(ticket.id);
          break;
        }
        case 'user': {
          // View first, then the highlight: setActiveView clears it.
          s.setActiveView('users');
          set((st) => { st.highlightUserId = hit.id; });
          break;
        }
        case 'team': {
          // The team doc's ref is the team name; apply it as the queue's
          // team filter. Clearing the query also drops the ES results, since
          // TopHeader's effect calls clearSearch on an empty query.
          s.setGlobalSearch('');
          s.setColumnFilter('team', hit.ref);
          s.setActiveView('all');
          break;
        }
        case 'macro':
          s.setSettingsSubPage('macros');
          s.setActiveView('settings');
          break;
        case 'routing':
          s.setSettingsSubPage('routing');
          s.setActiveView('settings');
          break;
        case 'reference':
          s.setSettingsSubPage('reference');
          s.setActiveView('settings');
          break;
        default:
          break;
      }
    },

    reindexSearch: async () => {
      if (!get().apiConnected()) {
        throw new Error('Reindex requires an API connection');
      }
      try {
        const count = await api.apiReindexSearch();
        get().pushToast(i18n.t('store.searchReindexed', { count }), 'success');
      } catch (err) {
        get().pushToast(
          i18n.t('store.searchReindexFailed', { error: err instanceof Error ? err.message : 'unknown error' }),
          'error',
        );
        throw err;
      }
    },

    // ---- In-app notifications (TODO_V6 #V6-3) ----

    /**
     * Page 1 of the caller's notifications. Failures are silent by design:
     * a failed fetch leaves the bell empty (the history page retries on
     * mount) rather than toasting an error on every boot.
     */
    refreshNotifications: async () => {
      if (!get().apiConnected()) return;
      set((s) => { s.notificationsLoading = true; });
      try {
        const page = await api.apiFetchNotifications();
        if (!get().apiConnected()) return; // session ended mid-flight
        set((s) => {
          s.notifications = page.items;
          s.notificationsCursor = page.nextCursor;
          s.notificationsUnread = page.unreadCount;
        });
      } catch {
        // Silent — see above.
      } finally {
        if (get().apiConnected()) set((s) => { s.notificationsLoading = false; });
      }
    },

    /** Appends the next keyset page (history page lazy loading). */
    loadMoreNotifications: async () => {
      const cursor = get().notificationsCursor;
      if (!cursor || !get().apiConnected()) return;
      set((s) => { s.notificationsLoading = true; });
      try {
        const page = await api.apiFetchNotifications(api.NOTIFICATIONS_PAGE_SIZE, cursor);
        if (!get().apiConnected()) return; // session ended mid-flight
        set((s) => {
          // Dedupe by id: a live push may already hold a row the page
          // contains (the cursor was computed server-side a moment ago).
          const known = new Set(s.notifications.map((n) => n.id));
          for (const item of page.items) {
            if (!known.has(item.id)) s.notifications.push(item);
          }
          s.notificationsCursor = page.nextCursor;
          s.notificationsUnread = page.unreadCount;
        });
      } catch {
        // Keep what is loaded; the button stays for a retry.
      } finally {
        if (get().apiConnected()) set((s) => { s.notificationsLoading = false; });
      }
    },

    markNotificationRead: async (id) => {
      if (!get().apiConnected()) return;
      const existing = get().notifications.find((n) => n.id === id);
      if (!existing || existing.read) return;
      try {
        const marked = await api.apiMarkNotificationRead(id);
        if (!get().apiConnected()) return; // session ended mid-flight
        if (!marked) return; // not the caller's row (or gone) — nothing to change
        set((s) => {
          const row = s.notifications.find((n) => n.id === id);
          if (row && !row.read) {
            row.read = true;
            s.notificationsUnread = Math.max(0, s.notificationsUnread - 1);
          }
        });
      } catch (err) {
        apiFail(get, 'Mark notification read')(err);
      }
    },

    markAllNotificationsRead: async () => {
      if (!get().apiConnected()) return;
      if (get().notificationsUnread === 0) return;
      try {
        await api.apiMarkAllNotificationsRead();
        if (!get().apiConnected()) return; // session ended mid-flight
        set((s) => {
          // The server marked every unread row in the caller's pool; the
          // held list may be a lazy-loaded subset, but from the user's
          // side nothing is unread anymore.
          for (const n of s.notifications) n.read = true;
          s.notificationsUnread = 0;
        });
      } catch (err) {
        apiFail(get, 'Mark all notifications read')(err);
      }
    },

    /**
     * Marks one notification read and, when it points at a ticket the
     * caller holds, opens it in the drawer. A notification for a ticket no
     * longer visible (deleted, or out of scope) still marks read — the
     * snapshot outlives the ticket by design.
     */
    openNotification: (id) => {
      const state = get();
      const notification = state.notifications.find((n) => n.id === id);
      if (!notification) return;
      if (!notification.read) void state.markNotificationRead(id);
      if (notification.ticketId) {
        const ticket = state.tickets.find(
          (t) => t.serverId === notification.ticketId || (notification.ticketNumber != null && t.id === notification.ticketNumber),
        );
        if (ticket) state.selectTicket(ticket.id);
      }
    },

    refreshPresence: async () => {
      if (!get().apiConnected()) return;
      try {
        const ids = await api.apiFetchUsersOnline();
        // Session ended mid-flight: logout clears both the token and
        // `sessionReady` — check the latter too, so a stale snapshot can
        // never re-populate the wiped set.
        if (!get().apiConnected() || !get().sessionReady) return;
        // Replace, not merge: the query is the server's authoritative
        // snapshot at bootstrap. Transitions that land after it are applied
        // on top by the stream handler.
        set((s) => {
          s.onlineUserIds = ids;
        });
      } catch {
        // Presence is best-effort: a failed fetch simply leaves the online
        // dots off until the next bootstrap or stream transition. Never
        // toasts — presence is decoration, not a workflow.
      }
    },

    pushToast: (message, tone = 'info') =>
      set((s) => {
        s.toasts.push({ id: nextId('toast'), message, tone });
        if (s.toasts.length > 4) s.toasts.shift();
      }),
    dismissToast: (id) =>
      set((s) => {
        s.toasts = s.toasts.filter((t) => t.id !== id);
      }),

    // ---- API-backed actions ----

    apiConnected: () => getToken() !== null,

    bootstrap: async () => {
      if (!get().apiConnected()) return;
      // Phase 1 — identity. Until `me` resolves the store still holds the
      // seed demo user, so the workspace must not render (App gates on
      // `sessionReady`). If the session cannot be verified at all (expired
      // token, API unreachable), fall back to the login screen instead of
      // rendering an unverified workspace.
      let me;
      try {
        me = await api.apiMe();
      } catch (err) {
        api.apiLogout();
        get().pushToast(
          `Session could not be restored: ${err instanceof Error ? err.message : 'unknown error'}`,
          'error',
        );
        return;
      }
      if (me && get().apiConnected()) get().setCurrentUser(me); // guard mid-flight logout
      set((s) => { s.sessionReady = true; });
      // Live sync starts as soon as the identity is established (V6-2): the
      // event handler tolerates a still-loading store — an event for a ticket
      // not loaded yet simply queues a list refresh, which the coalescer
      // merges with phase 2's own fetches.
      startTicketEvents();
      // The notification stream (V6-3) rides along: pushes are snapshots,
      // so they land in the list even while phase 2 is still fetching.
      startUserEvents();
      // Presence (V6-4): the stream applies single-user transitions as they
      // happen; the initial set is fetched with phase 2 (best-effort).
      startPresenceEvents();
      // Phase 2 — data. Permission-scoped fetches: skip the ones this
      // session's server-computed effective permissions (PR #38) do not
      // allow, so a requester's bootstrap cannot hard-fail on a 403
      // (routing.read is not in the REQUESTER baseline). Real transport
      // errors still reject through the uncaught core fetches and toast —
      // but the session is already established, so this no longer signs
      // anyone out.
      try {
        const granted = get().currentUser.permissions ?? [];
        await Promise.all([
          get().refreshTickets(),
          get().refreshMacros(),
          granted.includes('routing.read')
            ? get().refreshRoutingRules()
            : Promise.resolve(),
          granted.includes('user.manage')
            ? get().refreshUsers().catch(() => undefined)
            : Promise.resolve(),
          get().refreshAgents(),
          get().refreshReferenceValues().catch(() => undefined),
          get().refreshSystemSettings(),
          get().refreshNotifications(),
          get().refreshPresence(),
        ]);
      } catch (err) {
        get().pushToast(
          `API bootstrap failed: ${err instanceof Error ? err.message : 'unknown error'}`,
          'error',
        );
      }
    },

    login: async (username, password) => {
      try {
        const user = await api.apiLogin(username, password);
        // The login payload already carries the profile and effective
        // permissions, so the session is verified the moment it lands —
        // no need to wait for bootstrap's `me` round-trip.
        set((s) => { s.currentUser = user; s.sessionReady = true; });
        get().pushToast(i18n.t('store.signedInAs', { name: user.name }), 'success');
        await get().bootstrap();
      } catch (err) {
        get().pushToast(
          `Login failed: ${err instanceof Error ? err.message : 'unknown error'}`,
          'error',
        );
        throw err;
      }
    },

    logout: () => {
      // Stop the event stream first (V6-2): no event may land against the
      // state that the wipe below is about to clear. Same for the
      // notification stream (V6-3), the presence stream (V6-4), and any
      // pending reconnect reconcile (V6-5).
      stopTicketEventsStream();
      stopUserEventsStream();
      stopPresenceEventsStream();
      clearReconcileTimer();
      api.apiLogout();
      // Auth wall (v2 #12): wipe session data so nothing remains on screen
      // after signing out — the app returns to the login screen empty.
      set((s) => {
        s.sessionReady = false;
        s.tickets = [];
        s.agents = [];
        s.users = [];
        s.macros = [];
        s.routingRules = [];
        s.smtpSettings = null;
        s.emailTemplates = [];
        s.emailOutbox = [];
        s.permissionKeys = [];
        s.roleGrants = [];
        s.userGrantOverview = [];
        s.referenceValues = [];
        s.analytics = null;
        s.analyticsLoading = false;
        s.notifications = [];
        s.notificationsUnread = 0;
        s.notificationsCursor = null;
        s.notificationsLoading = false;
        s.onlineUserIds = [];
        // Loading state has to clear too, or the next session opens on a
        // skeleton that never resolves (v2 #13).
        s.busy = false;
        s.ticketsLoading = false;
        s.ticketsLoaded = false;
        inflight = 0;
        s.selectedTicketId = null;
        s.createModalOpen = false;
        s.bulkSelection = [];
        s.activeView = 'all';
        s.highlightUserId = null;
        s.settingsSubPage = 'general';
        // The horizon is server policy: bootstrap re-fetches it on the next
        // sign-in, so fall back to the default rather than keeping the
        // previous session's value in the signed-out demo state.
        s.slaAtRiskThresholdMinutes = 30;
      });
      get().pushToast(i18n.t('store.signedOut'), 'info');
    },

    refreshTickets: async () => {
      if (!get().apiConnected()) return;
      // Only the first load shows skeletons; later refreshes keep the current
      // rows on screen and rely on the progress line, so the table never
      // blanks out under the user.
      //
      // Gated on an explicit flag rather than inferred from the row count,
      // which would break as soon as the server returned the same number of
      // tickets as the seed data.
      const firstLoad = !get().ticketsLoaded;
      if (firstLoad) set((s) => { s.ticketsLoading = true; });
      try {
        const tickets = await trackBusy(() => api.apiFetchTickets());
        if (!get().apiConnected()) return; // session ended mid-flight (v2 #12)
        set((s) => {
          s.tickets = tickets;
          s.ticketsLoaded = true;
        });
      } finally {
        if (firstLoad) set((s) => { s.ticketsLoading = false; });
      }
    },
    refreshMacros: async () => {
      if (!get().apiConnected()) return;
      const macros = await trackBusy(() => api.apiFetchMacros());
      if (!get().apiConnected()) return;
      set((s) => { s.macros = macros; });
    },
    refreshRoutingRules: async () => {
      if (!get().apiConnected()) return;
      const rules = await trackBusy(() => api.apiFetchRoutingRules());
      if (!get().apiConnected()) return;
      set((s) => { s.routingRules = rules; });
    },
    refreshAgents: async () => {
      if (!get().apiConnected()) return;
      const agents = await trackBusy(() => api.apiFetchAgents());
      if (!get().apiConnected()) return;
      set((s) => { s.agents = agents; });
    },
    refreshUsers: async () => {
      if (!get().apiConnected()) return;
      const users = await trackBusy(() => api.apiFetchUsers());
      if (!get().apiConnected()) return;
      set((s) => { s.users = users; });
    },

    apiCreateTicket: async (input) => {
      const created = await api.apiCreateTicket({
        subject: input.subject,
        description: input.description,
        category: input.category,
        priority: input.priority,
        environment: input.environment,
        asset: input.affectedAssetId,
        tags: input.tags,
      });
      await get().refreshTickets();
      get().pushToast(i18n.t('store.created', { id: created.id }), 'success');
      return created.id;
    },

    apiUpdateTicketField: async (id, key, value) => {
      const patch: Record<string, unknown> = {};
      if (key === 'status') patch.status = value as TicketStatus;
      else if (key === 'priority') patch.priority = value as TicketPriority;
      else if (key === 'assigneeId') patch.assigneeId = value as string | null;
      else if (key === 'subject') patch.subject = value as string;
      else if (key === 'description') patch.description = value as string;
      else if (key === 'tags') patch.tags = value as string[];
      else if (key === 'resolutionNotes') patch.resolutionNotes = value as string;
      else if (key === 'category') patch.category = value as TicketCategory;
      else if (key === 'environment') patch.environment = value as Environment;
      else if (key === 'affectedAssetId') patch.asset = value as string;
      else if (key === 'assignedTeam') patch.assignedTeam = value as string;
      else if (key === 'slaRemainingMinutes') patch.slaRemainingMinutes = value as number;
      else return; // field not supported by the API
      await api.apiUpdateTicket(serverIdOf(id), patch);
      await get().refreshTickets();
    },

    apiSetTicketStatus: async (id, status) => {
      await api.apiUpdateTicket(serverIdOf(id), { status });
      await get().refreshTickets();
    },

    apiAddComment: async (ticketId, body, isInternalNote) => {
      await api.apiAddComment(serverIdOf(ticketId), body, isInternalNote);
      await get().refreshTickets();
    },

    apiEditComment: async (_ticketId, commentId, body) => {
      await api.apiEditComment(commentId, body);
      await get().refreshTickets();
    },

    apiAddSubtask: async (ticketId, title) => {
      await api.apiAddSubtask(serverIdOf(ticketId), title);
      await get().refreshTickets();
    },

    apiToggleSubtask: async (_ticketId, subtaskId) => {
      const t = get().tickets.find((x) => x.id === _ticketId);
      const st = t?.subtasks.find((x) => x.id === subtaskId);
      const next = !(st?.completed ?? false);
      // Optimistic local flip so rapid successive toggles compute alternating
      // targets instead of reading stale pre-refresh state.
      set((s) => {
        const tk = s.tickets.find((x) => x.id === _ticketId);
        const item = tk?.subtasks.find((x) => x.id === subtaskId);
        if (item) item.completed = next;
      });
      await api.apiToggleSubtask(subtaskId, next);
      await get().refreshTickets();
    },

    apiRemoveSubtask: async (_ticketId, subtaskId) => {
      await api.apiRemoveSubtask(subtaskId);
      await get().refreshTickets();
    },

    apiUpsertMacro: async (macro) => {
      if (macro.id) {
        await api.apiUpdateMacro(macro.id, {
          name: macro.title,
          shortcut: macro.shortcut,
          body: macro.bodyTemplate,
        });
      } else {
        await api.apiCreateMacro(macro.title, macro.shortcut, macro.bodyTemplate);
      }
      await get().refreshMacros();
    },

    apiDeleteMacro: async (id) => {
      await api.apiDeleteMacro(id);
      await get().refreshMacros();
    },

    apiUpdateRoutingRule: async (id, patch) => {
      const rule = get().routingRules.find((r) => r.id === id);
      if (!rule) return;
      await api.apiUpsertRoutingRule({
        category: patch.category ?? rule.category,
        team: patch.team ?? rule.team,
        slaMinutes: patch.slaTargetMinutes ?? rule.slaTargetMinutes,
        assigneeId: patch.assigneeId !== undefined ? patch.assigneeId : rule.assigneeId,
      });
      await get().refreshRoutingRules();
    },
    apiCreateUser: async (input) => {
      await api.apiCreateUser(input);
      await get().refreshUsers();
    },
    apiUpdateUser: async (id, patch) => {
      await api.apiUpdateUser(id, patch);
      await get().refreshUsers();
    },
    apiDeleteUser: async (id) => {
      await api.apiDeleteUser(id);
      await get().refreshUsers();
    },
  })),
);

export function selectFilteredTickets(state: TicketState): EnterpriseTicket[] {
  const { tickets, filters, currentUser, activeView } = state;
  const q = filters.globalSearch.trim().toLowerCase();
  const idQ = filters.idSubject.trim().toLowerCase();

  // Elasticsearch results (V3-5) take precedence over client-side matching:
  // map ticket hits to their store ids. null = ES unavailable → DB filter.
  const esTicketIds: Set<string> | null =
    state.searchResults !== null
      ? new Set(
          state.searchResults
            .filter((h) => h.type === 'ticket')
            .map((h) => tickets.find((t) => t.id === h.ref || t.serverId === h.id)?.id ?? ''),
        )
      : null;

  return tickets.filter((t) => {
    if (activeView === 'my_queue' && t.assigneeId !== currentUser.id) return false;
    if (activeView === 'sla_risk' && !(t.slaRemainingMinutes <= state.slaAtRiskThresholdMinutes && t.status !== 'resolved' && t.status !== 'closed')) return false;
    if (esTicketIds !== null) {
      if (filters.globalSearch.trim() && !esTicketIds.has(t.id)) return false;
    } else if (q) {
      // Requester name joins the haystack so dropping the requester free-text
      // box (V5-16) does not regress fallback-mode people search — ES indexes
      // people, the client fallback should match the same surface.
      const hay = [t.id, t.subject, t.requester.name, t.requester.email, t.affectedAssetId, ...t.tags].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (idQ && !`${t.id} ${t.subject}`.toLowerCase().includes(idQ)) return false;
    if (filters.priority && t.priority !== filters.priority) return false;
    if (filters.category && t.category !== filters.category) return false;
    if (filters.environment && t.environment !== filters.environment) return false;
    if (filters.department && t.requester.department !== filters.department) return false;
    if (filters.team && t.assignedTeam !== filters.team) return false;
    if (filters.assignee === UNASSIGNED_FILTER) {
      if (t.assigneeId) return false;
    } else if (filters.assignee && t.assigneeId !== filters.assignee) return false;
    if (filters.base && t.requester.base !== filters.base) return false;
    if (filters.statusPills !== 'all' && !filters.statusPills.includes(t.status)) return false;
    if (filters.tagFilters.length > 0 && !filters.tagFilters.every((tag) => t.tags.includes(tag))) return false;
    return true;
  });
}
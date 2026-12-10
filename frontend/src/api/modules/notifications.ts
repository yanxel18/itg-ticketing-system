import { gql } from '@apollo/client';
import { apolloClient } from '../client';

// ---- In-app notifications (TODO_V6 #V6-3) ----

/**
 * The wire enum, mirroring the backend's Prisma `NotificationType`. Kept as
 * a runtime array so tests can assert every type has display metadata
 * (title key, toast key, icon) — a new backend type without UI would
 * otherwise render blank.
 */
export const NOTIFICATION_TYPES = [
  'TICKET_CREATED',
  'TICKET_ASSIGNED',
  'COMMENT_ADDED',
  'STATUS_CHANGED',
  'TICKET_ESCALATED',
  'RESOLVED',
  'TICKET_DELETED',
  'SETTINGS_CHANGED',
] as const;

export type NotificationKind = (typeof NOTIFICATION_TYPES)[number];

/**
 * One notification row. A snapshot with no foreign keys, so it outlives the
 * ticket it refers to (a deleted ticket still shows its number and subject).
 * `detail` carries a status key (`STATUS_CHANGED`: "OLD → NEW",
 * `TICKET_ESCALATED`: old status, `RESOLVED`: terminal status) or free text
 * (comment excerpt, settings description) — render it through
 * `describeNotificationDetail` in `store/notificationMeta.ts`, never raw.
 */
export interface AppNotification {
  id: string;
  type: NotificationKind;
  ticketId: string | null;
  ticketNumber: string | null;
  subject: string | null;
  actorName: string | null;
  detail: string | null;
  read: boolean;
  createdAt: string;
}

/** One keyset-paginated page of notifications (newest first). */
export interface NotificationPage {
  items: AppNotification[];
  /** Opaque cursor for the next (older) page; null when the list is exhausted. */
  nextCursor: string | null;
  /** Server-side unread total — the badge is never derived from the page. */
  unreadCount: number;
}

/** Page size requested from the server (mirrors its DEFAULT_PAGE_SIZE). */
export const NOTIFICATIONS_PAGE_SIZE = 15;

const NOTIFICATION_FIELDS = `
        id
        type
        ticketId
        ticketNumber
        subject
        actorName
        detail
        read
        createdAt`;

/**
 * Page 1 (or a cursor page) of the caller's notifications. Owner-only by
 * design — the backend resolver carries no permission guard, every failure
 * path here is the caller's decision to surface (the store keeps it silent:
 * a failed fetch leaves the bell empty, never an error toast on boot).
 */
export async function apiFetchNotifications(
  limit: number = NOTIFICATIONS_PAGE_SIZE,
  cursor?: string | null,
): Promise<NotificationPage> {
  const result = await apolloClient.query<{ notifications: NotificationPage }>({
    query: gql`
      query Notifications($limit: Int, $cursor: String) {
        notifications(limit: $limit, cursor: $cursor) {
          items {${NOTIFICATION_FIELDS}
          }
          nextCursor
          unreadCount
        }
      }
    `,
    variables: { limit, cursor: cursor ?? null },
    fetchPolicy: 'network-only',
  });
  return result.data!.notifications;
}

/** Marks one notification read. Returns false when the row is not the caller's. */
export async function apiMarkNotificationRead(id: string): Promise<boolean> {
  const result = await apolloClient.mutate<{ markNotificationRead: boolean }>({
    mutation: gql`
      mutation MarkNotificationRead($id: ID!) {
        markNotificationRead(id: $id)
      }
    `,
    variables: { id },
  });
  return result.data!.markNotificationRead;
}

/** Marks every unread notification read; returns how many rows changed. */
export async function apiMarkAllNotificationsRead(): Promise<number> {
  const result = await apolloClient.mutate<{ markAllNotificationsRead: number }>({
    mutation: gql`
      mutation MarkAllNotificationsRead {
        markAllNotificationsRead
      }
    `,
  });
  return result.data!.markAllNotificationsRead;
}

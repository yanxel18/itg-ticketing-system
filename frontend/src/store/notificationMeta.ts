import {
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  RefreshCw,
  Settings,
  Ticket,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { TFunction } from 'i18next';
import type { AppNotification, NotificationKind } from '../api/modules';

/**
 * Display metadata for in-app notifications (TODO_V6 #V6-3).
 *
 * One source of truth for the panel, the history page and the store's
 * toasts: every backend `NotificationType` must have a title key, a toast
 * key and an icon/accent — `test/store/notificationMeta.spec.ts` pins the
 * coverage so a new wire type cannot render blank.
 *
 * Accent tints use the `-50`/`-600` pairs that `index.css` already restates
 * under `.dark` (translucent tint + lighter text), so both themes stay
 * legible without a `dark:` variant in the components.
 */

/** i18n key of the row heading, per notification type. */
export const TYPE_TITLE_KEYS: Record<NotificationKind, string> = {
  TICKET_CREATED: 'notifications.typeTicketCreated',
  TICKET_ASSIGNED: 'notifications.typeTicketAssigned',
  COMMENT_ADDED: 'notifications.typeCommentAdded',
  STATUS_CHANGED: 'notifications.typeStatusChanged',
  TICKET_ESCALATED: 'notifications.typeEscalated',
  RESOLVED: 'notifications.typeResolved',
  TICKET_DELETED: 'notifications.typeDeleted',
  SETTINGS_CHANGED: 'notifications.typeSettingsChanged',
};

/** i18n key of the realtime toast, per notification type. */
export const TOAST_KEYS: Record<NotificationKind, string> = {
  TICKET_CREATED: 'notifications.toastTicketCreated',
  TICKET_ASSIGNED: 'notifications.toastTicketAssigned',
  COMMENT_ADDED: 'notifications.toastCommentAdded',
  STATUS_CHANGED: 'notifications.toastStatusChanged',
  TICKET_ESCALATED: 'notifications.toastEscalated',
  RESOLVED: 'notifications.toastResolved',
  TICKET_DELETED: 'notifications.toastDeleted',
  SETTINGS_CHANGED: 'notifications.toastSettingsChanged',
};

/** Icon + accent classes per notification type. */
export const NOTIFICATION_META: Record<
  NotificationKind,
  { icon: typeof Ticket; accent: string }
> = {
  TICKET_CREATED: { icon: Ticket, accent: 'bg-blue-50 text-blue-600' },
  TICKET_ASSIGNED: { icon: UserCheck, accent: 'bg-violet-50 text-violet-600' },
  COMMENT_ADDED: { icon: MessageSquare, accent: 'bg-sky-50 text-sky-600' },
  STATUS_CHANGED: { icon: RefreshCw, accent: 'bg-amber-50 text-amber-600' },
  TICKET_ESCALATED: { icon: AlertTriangle, accent: 'bg-orange-50 text-orange-600' },
  RESOLVED: { icon: CheckCircle2, accent: 'bg-emerald-50 text-emerald-600' },
  TICKET_DELETED: { icon: Trash2, accent: 'bg-red-50 text-red-600' },
  SETTINGS_CHANGED: { icon: Settings, accent: 'bg-purple-50 text-purple-600' },
};

/**
 * Localizes a notification's `detail` for display.
 *
 * The wire format mixes canonical status keys (`STATUS_CHANGED`:
 * "OLD → NEW", `TICKET_ESCALATED`: old status, `RESOLVED`: terminal status)
 * with free text (comment excerpt, settings description). Status keys are
 * lowercase i18n keys under `status.*` — the same `.toLowerCase()` bridge
 * the analytics slices and search panel use — and free text passes through.
 */
export function describeNotificationDetail(t: TFunction, notification: AppNotification): string | null {
  const detail = notification.detail;
  if (!detail) return null;
  switch (notification.type) {
    case 'STATUS_CHANGED': {
      const parts = detail.split(' → ');
      if (parts.length === 2 && parts[0] && parts[1]) {
        return `${t(`status.${parts[0].toLowerCase()}`)} → ${t(`status.${parts[1].toLowerCase()}`)}`;
      }
      // Old status was null when the event fired — detail is a bare key.
      return t(`status.${detail.toLowerCase()}`);
    }
    case 'TICKET_ESCALATED':
      return t('notifications.escalatedFrom', {
        status: t(`status.${detail.toLowerCase()}`),
      });
    case 'RESOLVED':
      // 'RESOLVED' repeats the type title; 'CLOSED' adds information.
      return detail === 'RESOLVED' ? null : t(`status.${detail.toLowerCase()}`);
    default:
      return detail;
  }
}

import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import { formatRelativeTime } from '../../i18n';
import type { AppNotification } from '../../api/modules';
import { NOTIFICATION_META, TYPE_TITLE_KEYS, describeNotificationDetail } from '../../store/notificationMeta';

/**
 * One notification row — shared by the header bell's panel and the history
 * page so the two never drift. The accent tint and icon come from
 * `NOTIFICATION_META` (per-type colour, dark-mode aware); the detail line
 * goes through `describeNotificationDetail`, never rendered raw, because
 * status-typed details arrive as canonical wire keys.
 */
export default function NotificationItem({
  notification,
  onOpen,
}: {
  notification: AppNotification;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const meta = NOTIFICATION_META[notification.type];
  const Icon = meta.icon;
  const detail = describeNotificationDetail(t, notification);
  const hasMetaLine = Boolean(notification.ticketNumber || notification.actorName || detail);

  return (
    <button
      type="button"
      onClick={() => onOpen(notification.id)}
      className={clsx(
        'flex w-full items-start gap-3 border-b border-slate-50 px-3 py-2.5 text-left transition-colors last:border-b-0 hover:bg-slate-100',
        !notification.read && 'bg-indigo-50',
      )}
    >
      <span
        className={clsx(
          'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
          meta.accent,
        )}
        aria-hidden="true"
      >
        <Icon size={15} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span
            className={clsx(
              'truncate text-[13px]',
              notification.read ? 'text-slate-700' : 'font-semibold text-slate-900',
            )}
          >
            {t(TYPE_TITLE_KEYS[notification.type])}
            {notification.subject && (
              <span className="font-normal text-slate-500"> · {notification.subject}</span>
            )}
          </span>
          <span className="shrink-0 text-[11px] tabular-nums text-slate-400">
            {formatRelativeTime(new Date(notification.createdAt))}
          </span>
        </span>
        {hasMetaLine && (
          <span className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
            {notification.ticketNumber && (
              <span className="shrink-0 font-mono">{notification.ticketNumber}</span>
            )}
            {notification.actorName && <span className="truncate">· {notification.actorName}</span>}
            {detail && <span className="truncate">· {detail}</span>}
          </span>
        )}
      </span>
      {!notification.read && (
        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500" aria-hidden="true" />
      )}
    </button>
  );
}

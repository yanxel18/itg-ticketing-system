import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';
import NotificationItem from './NotificationItem';

/**
 * Notification history page (TODO_V6 #V6-3), reached from the bell panel's
 * "View all". Lazy-loads older pages with the server's opaque keyset
 * cursor; live pushes prepend here too, so the page never needs a manual
 * refresh to stay current.
 */
export default function NotificationsView() {
  const { t } = useTranslation();
  const notifications = useTicketStore((s) => s.notifications);
  const notificationsUnread = useTicketStore((s) => s.notificationsUnread);
  const notificationsCursor = useTicketStore((s) => s.notificationsCursor);
  const notificationsLoading = useTicketStore((s) => s.notificationsLoading);
  const refreshNotifications = useTicketStore((s) => s.refreshNotifications);
  const loadMoreNotifications = useTicketStore((s) => s.loadMoreNotifications);
  const markAllNotificationsRead = useTicketStore((s) => s.markAllNotificationsRead);
  const openNotification = useTicketStore((s) => s.openNotification);

  // Self-heal: bootstrap's fetch is silent on failure, so a visit that
  // finds an empty list retries once. Reading through getState() keeps the
  // effect mount-only — a populated list is never re-fetched (which would
  // drop already lazy-loaded pages).
  useEffect(() => {
    if (useTicketStore.getState().notifications.length === 0) {
      void refreshNotifications();
    }
  }, [refreshNotifications]);

  return (
    <div className="px-4 pb-6">
      {notificationsUnread > 0 && (
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            onClick={() => void markAllNotificationsRead()}
            className="text-xs font-medium text-indigo-600 hover:underline"
          >
            {t('notifications.markAllRead')}
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {notifications.length === 0 ? (
          notificationsLoading ? (
            <div className="px-4 py-12 text-center text-sm text-slate-500">
              {t('notifications.loadingMore')}
            </div>
          ) : (
            <div className="px-4 py-12 text-center">
              <p className="text-sm text-slate-600">{t('notifications.empty')}</p>
              <p className="mt-1 text-xs text-slate-400">{t('notifications.emptyHint')}</p>
            </div>
          )
        ) : (
          notifications.map((notification) => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              onOpen={openNotification}
            />
          ))
        )}
      </div>

      {notificationsCursor && (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            onClick={() => void loadMoreNotifications()}
            disabled={notificationsLoading}
            className="btn-secondary"
          >
            {notificationsLoading ? t('notifications.loadingMore') : t('notifications.loadMore')}
          </button>
        </div>
      )}
    </div>
  );
}

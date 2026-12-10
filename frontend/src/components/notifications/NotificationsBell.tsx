import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';
import NotificationItem from './NotificationItem';

/** How many rows the panel previews; the history page carries the rest. */
const PANEL_PREVIEW_SIZE = 8;

/**
 * The header bell (TODO_V6 #V6-3): unread badge, a Facebook-style dropdown
 * previewing the newest notifications, mark-all-read, and a link to the
 * full history page.
 *
 * Dismissal follows the V5-14 lesson — outside **mousedown**, not click:
 * the panel can unmount between the two events and a click listener would
 * miss it. Escape closes as well.
 */
export default function NotificationsBell() {
  const { t } = useTranslation();
  const notifications = useTicketStore((s) => s.notifications);
  const unread = useTicketStore((s) => s.notificationsUnread);
  const openNotification = useTicketStore((s) => s.openNotification);
  const markAllNotificationsRead = useTicketStore((s) => s.markAllNotificationsRead);
  const setActiveView = useTicketStore((s) => s.setActiveView);

  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocumentMouseDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocumentMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocumentMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const preview = notifications.slice(0, PANEL_PREVIEW_SIZE);

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={unread > 0 ? t('notifications.unreadAria', { count: unread }) : t('notifications.bellLabel')}
        title={t('notifications.bellLabel')}
        className="relative rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100"
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-none text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('notifications.title')}
          className="absolute right-0 top-full z-50 mt-1.5 w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <span className="text-sm font-semibold text-slate-900">{t('notifications.title')}</span>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead()}
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                {t('notifications.markAllRead')}
              </button>
            )}
          </div>

          <div className="max-h-[24rem] overflow-y-auto">
            {preview.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm text-slate-600">{t('notifications.empty')}</p>
                <p className="mt-1 text-xs text-slate-400">{t('notifications.emptyHint')}</p>
              </div>
            ) : (
              preview.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onOpen={(id) => {
                    openNotification(id);
                    setOpen(false);
                  }}
                />
              ))
            )}
          </div>

          <div className="border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setActiveView('notifications');
              }}
              className="w-full px-3 py-2 text-center text-xs font-medium text-indigo-600 transition-colors hover:bg-slate-100"
            >
              {t('notifications.viewAll')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

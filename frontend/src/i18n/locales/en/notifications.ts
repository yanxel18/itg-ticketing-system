// ---- In-app notifications (TODO_V6 #V6-3) ----
// `type*` keys are the row headings (also the toast fallback label when a
// ticket number is missing); `toast*` keys are the realtime toasts. Both
// sets are pinned against NOTIFICATION_TYPES by test/store/notificationMeta.spec.ts.
const bundle = {
  title: 'Notifications',
  bellLabel: 'Notifications',
  markAllRead: 'Mark all as read',
  viewAll: 'View all',
  empty: 'You\'re all caught up',
  emptyHint: 'New tickets, replies, and updates will appear here.',
  loadMore: 'Load more',
  loadingMore: 'Loading…',
  unreadAria: 'Notifications, {{count}} unread',
  escalatedFrom: 'from {{status}}',
  typeTicketCreated: 'New ticket',
  typeTicketAssigned: 'Assigned to you',
  typeCommentAdded: 'New reply',
  typeStatusChanged: 'Status changed',
  typeEscalated: 'Escalated',
  typeResolved: 'Resolved',
  typeDeleted: 'Ticket deleted',
  typeSettingsChanged: 'Settings updated',
  toastTicketCreated: 'New ticket {{ticket}}: {{subject}}',
  toastTicketAssigned: 'You were assigned {{ticket}}',
  toastCommentAdded: 'New reply on {{ticket}}: {{subject}}',
  toastStatusChanged: '{{ticket}}: status {{detail}}',
  toastEscalated: '{{ticket}} was escalated',
  toastResolved: '{{ticket}} was resolved',
  toastDeleted: '{{ticket}} was deleted',
  toastSettingsChanged: 'System settings were updated',
};

export default bundle;

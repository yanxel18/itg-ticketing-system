// ---- In-app notifications (TODO_V6 #V6-3) ----
// The key set must match en/notifications.ts exactly (compile-time via the
// TranslationResources annotation, runtime via test/i18n/i18n.spec.ts).
const bundle = {
  title: '通知',
  bellLabel: '通知',
  markAllRead: 'すべて既読にする',
  viewAll: 'すべて表示',
  empty: '新着通知はありません',
  emptyHint: '新しいチケット、返信、更新がここに表示されます。',
  loadMore: 'さらに読み込む',
  loadingMore: '読み込み中…',
  unreadAria: '通知（未読 {{count}} 件）',
  escalatedFrom: '{{status}} から',
  typeTicketCreated: '新しいチケット',
  typeTicketAssigned: '割り当てられました',
  typeCommentAdded: '新しい返信',
  typeStatusChanged: 'ステータス変更',
  typeEscalated: 'エスカレート',
  typeResolved: '解決されました',
  typeDeleted: 'チケット削除',
  typeSettingsChanged: '設定更新',
  toastTicketCreated: '新しいチケット {{ticket}}: {{subject}}',
  toastTicketAssigned: '{{ticket}} があなたに割り当てられました',
  toastCommentAdded: '{{ticket}} に新しい返信: {{subject}}',
  toastStatusChanged: '{{ticket}}: ステータス {{detail}}',
  toastEscalated: '{{ticket}} がエスカレートしました',
  toastResolved: '{{ticket}} が解決されました',
  toastDeleted: '{{ticket}} が削除されました',
  toastSettingsChanged: 'システム設定が更新されました',
};

export default bundle;

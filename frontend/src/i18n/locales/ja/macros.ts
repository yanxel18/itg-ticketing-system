// ---- Macros & routing ----
const bundle = {
  required: 'マクロのタイトルとショートカットは必須です',
  updated: 'マクロを更新しました',
  created: 'マクロを作成しました',
  title: '応答マクロ',
  newMacro: '新規マクロ',
  macroTitle: 'マクロタイトル',
  titlePlaceholder: '例: VPNセッションリセット',
  shortcut: 'トリガーショートカット',
  bodyTemplate: '本文テンプレート',
  bodyTemplateHint: "（{{ticket.id}}、{{requester.name}}、{{agent.name}} に対応）",
  livePreview: 'ライブプレビュー（サンプルチケット）',
  updateMacro: 'マクロを更新',
  createMacro: 'マクロを作成',
  cancelEdit: '編集をキャンセル',
  editAria: '{{title}} を編集',
  deleteAria: '{{title}} を削除',
  deleted: 'マクロ「{{title}}」を削除しました',
  routingTitle: 'チームルーティング＆SLAポリシー',
  routingDesc: '新規チケット作成時にカテゴリ別に適用されるデフォルトルーティング。',
  slaTarget: 'SLA目標: {{minutes}}分',
  teamPlaceholder: 'チーム',
  slaTargetTitle: 'SLA目標（分）',
  categoriesCovered: '対象カテゴリ:',
};

export default bundle;

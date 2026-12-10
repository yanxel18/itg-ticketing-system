// ---- Store toasts ----
const bundle = {
  tagApplied: 'タグ「{{tag}}」を{{count}}件のチケットに適用しました',
  noteAdded: '内部メモを{{count}}件のチケットに追加しました',
  created: '{{id}} を作成しました',
  passwordChanged: 'パスワードを変更しました',
  smtpSaved: 'SMTP設定を保存しました',
  templateSaved: 'テンプレートを保存しました',
  granted: '「{{permission}}」を付与しました',
  revoked: '「{{permission}}」を取り消しました',
  signedInAs: '{{name}} としてサインインしました',
  signedOut: 'サインアウトしました',
  refCreated: '参照値 {{key}} を作成しました',
  refUpdated: '参照値 {{key}} を更新しました',
  refArchived: '参照値 {{key}} をアーカイブしました',
  refRestored: '参照値 {{key}} を復元しました',
  refCreateFailed: '参照値の作成に失敗しました: {{error}}',
  refUpdateFailed: '参照値の更新に失敗しました: {{error}}',
  refArchiveFailed: '参照値のアーカイブに失敗しました: {{error}}',
  refRestoreFailed: '参照値の復元に失敗しました: {{error}}',
  searchReindexed: '検索インデックスを再構築しました（{{count}}件）',
  searchReindexFailed: '検索インデックスの再構築に失敗しました: {{error}}',
  slaHorizonSaved: 'SLAリスクしきい値を保存しました',
};

export default bundle;

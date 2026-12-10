/**
 * API localization (TODO_V3 #V3-1): message catalog for API-driven errors.
 * The frontend calls `t(errorCode, params)` from its i18next bundle; the
 * backend resolves the same code against the request's Accept-Language.
 */

export type ApiErrorCode =
  | 'AUTH_REQUIRED'
  | 'TOKEN_INVALID'
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_REQUIRED'
  | 'NAME_LENGTH'
  | 'PASSWORD_MIN'
  | 'EMAIL_REGISTERED'
  | 'USER_NOT_FOUND'
  | 'PASSWORD_INCORRECT'
  | 'USER_NOT_FOUND_OR_INACTIVE'
  | 'NOT_AUTHENTICATED'
  | 'MISSING_PERMISSIONS'
  | 'MACRO_SHORTCUT_EXISTS'
  | 'MACRO_NOT_FOUND'
  | 'REF_KEY_EXISTS'
  | 'REF_VALUE_NOT_FOUND'
  | 'REF_KEY_INVALID'
  | 'PORT_RANGE'
  | 'TEMPLATE_NOT_FOUND'
  | 'ROUTING_RULE_NOT_FOUND'
  | 'TICKET_NOT_FOUND'
  | 'OWN_TICKETS_ONLY'
  | 'NO_INTERNAL_NOTES'
  | 'COMMENT_NOT_FOUND'
  | 'EDIT_OWN_COMMENTS_ONLY'
  | 'CANNOT_DELETE_COMMENTS'
  | 'SUBTASK_NOT_FOUND'
  | 'EMAIL_INVALID'
  | 'FULLNAME_REQUIRED'
  | 'USERNAME_REQUIRED'
  | 'USERNAME_TAKEN'
  | 'FIELD_EXISTS'
  | 'USER_HAS_RECORDS'
  | 'RATE_LIMITED'
  | 'RATE_LIMITED_REQUESTS'
  | 'SMTP_ENC_KEY_REQUIRED'
  | 'SLA_HORIZON_INVALID'
  | 'GENERIC_ERROR';

export type ApiLocale = 'en' | 'ja';

const SUPPORTED: ApiLocale[] = ['en', 'ja'];

interface CatalogEntry {
  en: string;
  ja: string;
}

export const API_ERROR_MESSAGES: Record<ApiErrorCode, CatalogEntry> = {
  AUTH_REQUIRED: { en: 'Authentication required', ja: '認証が必要です' },
  TOKEN_INVALID: { en: 'Invalid or expired token', ja: 'トークンが無効または期限切れです' },
  INVALID_CREDENTIALS: { en: 'Invalid credentials', ja: '認証情報が正しくありません' },
  EMAIL_REQUIRED: { en: 'A valid email address is required', ja: '有効なメールアドレスが必要です' },
  NAME_LENGTH: { en: 'Name must be 1-100 characters', ja: '名前は1〜100文字で入力してください' },
  PASSWORD_MIN: { en: 'Password must be at least 8 characters', ja: 'パスワードは8文字以上である必要があります' },
  EMAIL_REGISTERED: { en: 'Email already registered', ja: 'このメールアドレスは登録済みです' },
  USER_NOT_FOUND: { en: 'User {id} not found', ja: 'ユーザー {id} が見つかりません' },
  PASSWORD_INCORRECT: { en: 'Current password is incorrect', ja: '現在のパスワードが正しくありません' },
  USER_NOT_FOUND_OR_INACTIVE: { en: 'User not found or inactive', ja: 'ユーザーが見つからないか、無効になっています' },
  NOT_AUTHENTICATED: { en: 'Not authenticated', ja: '認証されていません' },
  MISSING_PERMISSIONS: { en: 'Missing permissions: {permissions}', ja: '権限がありません: {permissions}' },
  MACRO_SHORTCUT_EXISTS: { en: 'Shortcut {shortcut} already exists', ja: 'ショートカット {shortcut} は既に存在します' },
  MACRO_NOT_FOUND: { en: 'Macro {id} not found', ja: 'マクロ {id} が見つかりません' },
  REF_KEY_EXISTS: { en: 'Reference value "{key}" already exists in this list', ja: '参照値「{key}」はこの一覧に既に存在します' },
  REF_VALUE_NOT_FOUND: { en: 'Reference value {id} not found', ja: '参照値 {id} が見つかりません' },
  REF_KEY_INVALID: { en: 'Reference key must be 1-64 letters, digits, or underscores', ja: '参照キーは1〜64文字の英数字またはアンダースコアで入力してください' },
  PORT_RANGE: { en: 'Port must be between 1 and 65535', ja: 'ポートは1〜65535の範囲で指定してください' },
  TEMPLATE_NOT_FOUND: { en: 'Template {id} not found', ja: 'テンプレート {id} が見つかりません' },
  ROUTING_RULE_NOT_FOUND: { en: 'Routing rule {id} not found', ja: 'ルーティングルール {id} が見つかりません' },
  TICKET_NOT_FOUND: { en: 'Ticket {id} not found', ja: 'チケット {id} が見つかりません' },
  OWN_TICKETS_ONLY: { en: 'You may only view your own tickets', ja: '自分のチケットのみ閲覧できます' },
  NO_INTERNAL_NOTES: { en: 'Cannot post internal notes', ja: '内部メモは投稿できません' },
  COMMENT_NOT_FOUND: { en: 'Comment {id} not found', ja: 'コメント {id} が見つかりません' },
  EDIT_OWN_COMMENTS_ONLY: { en: 'You can only edit your own comments', ja: '自分のコメントのみ編集できます' },
  CANNOT_DELETE_COMMENTS: { en: 'Cannot delete comments', ja: 'コメントを削除できません' },
  SUBTASK_NOT_FOUND: { en: 'Subtask {id} not found', ja: 'サブタスク {id} が見つかりません' },
  EMAIL_INVALID: { en: 'A valid email address is required', ja: '有効なメールアドレスが必要です' },
  FULLNAME_REQUIRED: { en: 'Full name is required', ja: '氏名を入力してください' },
  // Sign-in is by username, so an account without one can never authenticate.
  // The failure would otherwise only surface when the person first tries.
  USERNAME_REQUIRED: {
    en: 'Username is required — it is what the account signs in with',
    ja: 'ユーザー名を入力してください（サインインに使用します）',
  },
  USERNAME_TAKEN: { en: 'Username already taken', ja: 'このユーザー名は既に使用されています' },
  FIELD_EXISTS: { en: '{field} already exists', ja: '{field} は既に存在します' },
  USER_HAS_RECORDS: { en: 'User has related records (tickets, comments, or audit logs). Deactivate the account instead of deleting it.', ja: 'ユーザーに関連レコード（チケット、コメント、監査ログ）があります。削除する代わりにアカウントを無効化してください。' },
  RATE_LIMITED: { en: 'Too many failed login attempts. Try again in {minutes} minute(s).', ja: 'ログイン試行回数が多すぎます。{minutes}分後に再試行してください。' },
  // V4-3: general request throttling. Separate from RATE_LIMITED because that
  // copy is about failed *logins*; telling a client that flooded the API with
  // ordinary queries that it mistyped its password would be misleading.
  RATE_LIMITED_REQUESTS: {
    en: 'Too many requests. Please try again in {seconds} second(s).',
    ja: 'リクエストが多すぎます。{seconds}秒後に再試行してください。',
  },
  SMTP_ENC_KEY_REQUIRED: { en: 'SMTP_ENC_KEY must be set before storing an SMTP password in production', ja: '本番環境でSMTPパスワードを保存する前にSMTP_ENC_KEYを設定してください' },
  SLA_HORIZON_INVALID: {
    en: 'SLA at-risk horizon must be a whole number of minutes between 0 and 10080',
    ja: 'SLAリスクhorizonは0〜10080の整数分である必要があります',
  },
  GENERIC_ERROR: { en: 'Request failed', ja: 'リクエストが失敗しました' },
};

/** Pick a supported locale from an Accept-Language header ('ja,en;q=0.9' → 'ja'). */
export function resolveLocale(acceptLanguage: string | undefined): ApiLocale {
  if (!acceptLanguage) return 'en';
  for (const part of acceptLanguage.split(',')) {
    const tag = part.split(';')[0].trim().toLowerCase();
    const base = tag.split('-')[0];
    if ((SUPPORTED as string[]).includes(base)) return base as ApiLocale;
  }
  return 'en';
}

/**
 * Render a catalog message. Interpolation params use {name} placeholders,
 * matching i18next so frontend and backend produce identical text.
 */
export function formatMessage(
  code: ApiErrorCode,
  locale: ApiLocale,
  params?: Record<string, string | number>,
): string {
  let text = API_ERROR_MESSAGES[code]?.[locale] ?? API_ERROR_MESSAGES.GENERIC_ERROR.en;
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      text = text.replaceAll(`{${key}}`, String(value));
    }
  }
  return text;
}
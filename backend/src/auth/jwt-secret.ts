/**
 * JWT secret resolution with fail-fast validation (security audit v2 #5).
 *
 * The API must never run with a missing or well-known weak signing secret —
 * a leaked/default secret lets anyone forge ADMIN tokens.
 */

/** Secrets that appear in docs, examples, or old deployments — never accept. */
const WEAK_SECRETS = new Set([
  '',
  'change-me-in-production',
  'dev-secret-change-me',
  'secret',
  'jwt-secret',
  'your-secret-key',
]);

/** Minimum entropy proxy: 32 characters of key material. */
const MIN_LENGTH = 32;

export function resolveJwtSecret(value: string | undefined): string {
  const secret = (value ?? '').trim();
  if (WEAK_SECRETS.has(secret.toLowerCase())) {
    throw new Error(
      'JWT_SECRET is missing or uses a well-known weak value. ' +
        'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"',
    );
  }
  if (secret.length < MIN_LENGTH) {
    throw new Error(
      `JWT_SECRET is too short (${secret.length} < ${MIN_LENGTH} chars). Use a strong random secret.`,
    );
  }
  return secret;
}
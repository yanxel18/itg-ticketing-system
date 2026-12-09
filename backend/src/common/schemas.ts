import { z } from 'zod';
import { localizedBadRequest } from './localized-errors';
import { API_ERROR_MESSAGES, type ApiErrorCode } from './api-messages';

/**
 * Runtime input validation (TODO_V4 #V4-5).
 *
 * Before this, the same rules were hand-rolled in several places: `EMAIL_RE`
 * was declared twice (once in `users.service.ts`, once in `auth.service.ts`),
 * the 8-character password floor existed in both `assertStrongPassword` and an
 * inline check in `register()`, and the 1–100 name bound was a bare
 * `length` comparison. Those copies had already drifted — `register()` rejects
 * an invalid email with `EMAIL_REQUIRED` while `createUser` uses
 * `EMAIL_INVALID` for the identical input.
 *
 * These schemas are the single definition. They do two jobs:
 *
 *  1. **Type the values reaching a service.** A resolver hands over `unknown`
 *     in practice — GraphQL coerces scalars but not shapes — so parsing here
 *     is what makes `data.email` provably a string downstream.
 *  2. **Fail in the existing error format.** A rejected field maps to the
 *     matching `ApiErrorCode`, so the client receives the same localized
 *     `{ code, message }` shape it already handles, and the message comes back
 *     in the caller's language.
 *
 * Deliberately **not** done here: uniqueness checks (those need a DB read and
 * belong in the service), authorization, and password *strength* beyond the
 * established minimum — see `assertStrongPassword`, which stays the single
 * source for that policy so the two can never disagree.
 */

/**
 * The email rule the service layer has always used: something@something.tld,
 * without whitespace. Not `z.email()`, which also accepts bare domains and
 * would loosen the existing contract.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Trim + lowercase, which is how every caller has always normalised an email
 * before storing it. Folding it into the schema means the value cannot be
 * validated in one form and stored in another.
 */
const emailField = z
  .string({ message: 'EMAIL_REQUIRED' })
  .transform((v) => v.trim().toLowerCase());

/** Shared policy floor from security audit v2 #5; see assertStrongPassword. */
export const PASSWORD_MIN = 8;
export const NAME_MAX = 100;

export const emailSchema = emailField
  .pipe(
    z.string().min(1, { message: 'EMAIL_REQUIRED' }).regex(EMAIL_PATTERN, {
      message: 'EMAIL_INVALID',
    }),
  );

export const passwordSchema = z
  .string({ message: 'PASSWORD_MIN' })
  .min(PASSWORD_MIN, { message: 'PASSWORD_MIN' });

export const nameSchema = z
  .string({ message: 'FULLNAME_REQUIRED' })
  .trim()
  .min(1, { message: 'FULLNAME_REQUIRED' })
  .max(NAME_MAX, { message: 'NAME_LENGTH' });

/**
 * Sign-in identity. `AuthService.login` looks accounts up by username, so an
 * account created without one is unusable: it can never authenticate, and
 * nothing says so until the person first tries to sign in. Required, not
 * optional.
 *
 * Only the *required* rule lives here. The upper bound stays with the DTO's
 * `@MaxLength`, which already runs first — re-stating it would be the second
 * validator this file exists to avoid.
 */
export const usernameSchema = z
  .string({ message: 'USERNAME_REQUIRED' })
  .trim()
  .min(1, { message: 'USERNAME_REQUIRED' });

/**
 * Registration input (`auth.service.register`). Name bounds are 1–100 here,
 * matching the pre-zod inline check exactly.
 */
export const registerSchema = z.object({
  email: emailSchema,
  name: nameSchema,
  password: passwordSchema,
});

/**
 * Enumerated values mirrored from `prisma/schema.prisma`.
 *
 * Previously declared twice — `USER_BASES` in `users.resolver.ts` with the
 * role list hardcoded inline in the `@IsIn` decorators. `test/common/
 * schemas.spec.ts` pins both against the Prisma schema file, because a drift
 * here is invisible: the API keeps accepting a stale list right up until
 * Prisma rejects a value with an opaque constraint error.
 */
export const ROLES = ['ADMIN', 'AGENT', 'REQUESTER'] as const;
export const USER_BASES = ['JTY', 'CGTY', 'KKTY', 'MSTY', 'CCTY'] as const;

/**
 * Admin user creation — the fields `UsersService.create` actually reads.
 *
 * Deliberately narrower than the `CreateUserInput` GraphQL DTO: `base`/`role`
 * are already constrained by the DTO's `@IsIn`, and `title` passes through
 * untouched, so re-checking them here would be a second validator with no
 * effect. `password` is required by the schema even though the DTO allows
 * `undefined`, because the service would otherwise hand `undefined` to
 * `bcrypt.hash`.
 *
 * `username` is the one field the DTO does *not* fully cover: the DTO rejects
 * an over-long value, but a **blank** one would reach the service and be
 * stored as an empty username — and an account with no username can never
 * sign in. That is why it is checked here. `UsersService.update` applies the
 * same schema, so the two paths cannot disagree about what a valid username is.
 */
export const createUserSchema = z.object({
  email: emailSchema,
  username: usernameSchema,
  name: nameSchema,
  password: passwordSchema,
});

/**
 * Maps the first zod issue onto the matching catalog code and throws the same
 * localized `BadRequestException` the hand-rolled checks threw.
 *
 * Using the issue's `message` field as the code keeps each schema's message
 * site-specific (e.g. `EMAIL_REQUIRED` vs `EMAIL_INVALID`) while still
 * reusing one translation path. An unrecognised message falls back to
 * `GENERIC_ERROR` rather than leaking a raw schema string to the client.
 *
 * `remap` covers the one case where two endpoints share a schema but answered
 * differently before zod (`register` reports `EMAIL_REQUIRED`, `createUser`
 * reports `EMAIL_INVALID` for the same bad address).
 */
export function throwZodError(error: z.ZodError, remap?: Record<string, ApiErrorCode>): never {
  const first = error.issues[0];
  const raw = first?.message ?? '';
  const code = remap?.[raw] ?? raw;
  localizedBadRequest(isApiErrorCode(code) ? code : 'GENERIC_ERROR');
}

/**
 * Keys of `API_ERROR_MESSAGES` rather than a hand-written list.
 *
 * `API_ERROR_MESSAGES` is typed `Record<ApiErrorCode, CatalogEntry>`, so its keys
 * are exactly the union by construction. A hand-written list compiles fine and
 * then silently degrades to `GENERIC_ERROR` the moment a code is added — nothing
 * breaks loudly, the client just gets a worse message.
 */
const API_ERROR_CODES: ReadonlySet<string> = new Set(Object.keys(API_ERROR_MESSAGES));

/** Narrows an arbitrary string to a known `ApiErrorCode`. */
export function isApiErrorCode(value: string): value is ApiErrorCode {
  return API_ERROR_CODES.has(value);
}

/**
 * Parse-or-throw for a resolver/service input. Returns the parsed (and
 * transformed — trimmed) value, so callers stop re-trimming by hand.
 */
export function parseInput<T extends z.ZodType>(
  schema: T,
  value: unknown,
  remap?: Record<string, ApiErrorCode>,
): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) throwZodError(result.error, remap);
  return result.data;
}

/**
 * Parse one field against a single-field schema.
 *
 * Needed by partial updates (`UsersService.update`), where validating the
 * whole object would reject a patch that only touches one column.
 */
export function parseField<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  return parseInput(schema, value);
}
import { z } from 'zod';
import { localizedBadRequest } from './localized-errors';
import type { ApiErrorCode } from './api-messages';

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
 * Registration input (`auth.service.register`). Name bounds are 1–100 here,
 * matching the pre-zod inline check exactly.
 */
export const registerSchema = z.object({
  email: emailSchema,
  name: nameSchema,
  password: passwordSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

/**
 * Login input. Email is validated for shape only — a malformed email must not
 * be distinguishable from a wrong password, or the endpoint becomes an account
 * enumeration oracle. So the parse result is used for the *type*, and a shape
 * failure degrades to the same `INVALID_CREDENTIALS` path the service takes.
 */
export const loginSchema = z.object({
  email: z.string(),
  password: z.string(),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Self-service password change. */
export const changePasswordSchema = z.object({
  currentPassword: z.string(),
  newPassword: passwordSchema,
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

/**
 * Enumerated values mirrored from `prisma/schema.prisma`. Kept as literal
 * unions so a bad value is rejected here with a clear message rather than
 * surfacing later as an opaque Prisma constraint error. If Prisma gains a
 * value, these must be updated — `test/common/schemas.spec.ts` pins them
 * against the schema file.
 */
export const ROLES = ['ADMIN', 'AGENT', 'REQUESTER'] as const;
export const USER_BASES = ['JTY', 'CGTY', 'KKTY', 'MSTY', 'CCTY'] as const;

/**
 * Admin user creation. `username` is optional and blank-is-null, matching
 * `normalizeUsername`, so an empty string means "not set" rather than failing.
 */
export const createUserSchema = z.object({
  email: emailSchema,
  name: nameSchema,
  password: passwordSchema,
  username: z.string().trim().max(NAME_MAX).optional(),
  title: z.string().trim().max(NAME_MAX).optional(),
  base: z.enum(USER_BASES).optional(),
  role: z.enum(ROLES).optional(),
  active: z.boolean().optional(),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

/**
 * Maps the first zod issue onto the matching catalog code and throws the same
 * localized `BadRequestException` the hand-rolled checks threw.
 *
 * Using the issue's `message` field as the code keeps each schema's message
 * site-specific (e.g. `EMAIL_REQUIRED` vs `EMAIL_INVALID`) while still
 * reusing one translation path. An unrecognised message falls back to
 * `GENERIC_ERROR` rather than leaking a raw schema string to the client.
 */
export function throwZodError(error: z.ZodError): never {
  const first = error.issues[0];
  const code = (first?.message ?? '') as ApiErrorCode;
  localizedBadRequest(isApiErrorCode(code) ? code : 'GENERIC_ERROR');
}

/** Narrows an arbitrary string to a known `ApiErrorCode`. */
export function isApiErrorCode(value: string): value is ApiErrorCode {
  return (
    value === 'EMAIL_REQUIRED' ||
    value === 'EMAIL_INVALID' ||
    value === 'PASSWORD_MIN' ||
    value === 'NAME_LENGTH' ||
    value === 'FULLNAME_REQUIRED'
  );
}

/**
 * Parse-or-throw for a resolver/service input. Returns the parsed (and
 * transformed — trimmed) value, so callers stop re-trimming by hand.
 */
export function parseInput<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) throwZodError(result.error);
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
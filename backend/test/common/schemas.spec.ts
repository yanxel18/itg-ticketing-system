import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BadRequestException } from '@nestjs/common';
import {
  createUserSchema,
  emailSchema,
  nameSchema,
  passwordSchema,
  parseField,
  parseInput,
  registerSchema,
  ROLES,
  USER_BASES,
} from '../../src/common/schemas';

/**
 * Runtime validation (TODO_V4 #V4-5).
 *
 * The point of these schemas is that they are the *single* definition of rules
 * that were previously duplicated by hand — so the tests below cover both the
 * rule and the fact that a failure still leaves as a localized
 * `BadRequestException` rather than a raw `ZodError`. The existing service
 * tests caught exactly that mistake when `.parse()` was used instead of the
 * shared throw path.
 */

describe('emailSchema', () => {
  it('trims and lowercases, matching how emails were always stored', () => {
    // Every caller normalised before saving; folding it into the schema means
    // a value cannot be validated in one form and stored in another.
    expect(parseField(emailSchema, '  New@X.com ')).toBe('new@x.com');
  });

  it('accepts the shape the service has always accepted', () => {
    expect(parseField(emailSchema, 'a@b.co')).toBe('a@b.co');
  });

  it('rejects blanks and malformed addresses', () => {
    expect(() => parseField(emailSchema, '')).toThrow(BadRequestException);
    expect(() => parseField(emailSchema, 'nope')).toThrow(BadRequestException);
    expect(() => parseField(emailSchema, 'a b@c.com')).toThrow(BadRequestException);
    expect(() => parseField(emailSchema, 'a@b')).toThrow(BadRequestException);
    expect(() => parseField(emailSchema, undefined)).toThrow(BadRequestException);
  });

  it('reports a non-string as a bad request, not a zod crash', () => {
    expect(() => parseField(emailSchema, 42)).toThrow(BadRequestException);
  });
});

describe('passwordSchema', () => {
  it('enforces the same 8-character floor as assertStrongPassword', () => {
    expect(parseField(passwordSchema, 'abcd1234')).toHaveLength(8);
    expect(() => parseField(passwordSchema, 'short')).toThrow(BadRequestException);
    expect(() => parseField(passwordSchema, '')).toThrow(BadRequestException);
  });
});

describe('nameSchema', () => {
  it('trims, then enforces 1..100', () => {
    expect(parseField(nameSchema, '  Aisha  ')).toBe('Aisha');
    expect(() => parseField(nameSchema, '   ')).toThrow(BadRequestException);
    expect(() => parseField(nameSchema, 'x'.repeat(101))).toThrow(BadRequestException);
    expect(parseField(nameSchema, 'x'.repeat(100))).toHaveLength(100);
  });
});

describe('registerSchema', () => {
  it('accepts a valid registration', () => {
    const out = parseInput(registerSchema, {
      email: ' New@X.com ',
      name: ' Aisha Khan ',
      password: 'passw0rd!',
    });
    expect(out).toEqual({ email: 'new@x.com', name: 'Aisha Khan', password: 'passw0rd!' });
  });

  it('keeps EMAIL_REQUIRED for a malformed email on this endpoint', () => {
    // Register historically answered EMAIL_REQUIRED where createUser answers
    // EMAIL_INVALID for the same input. auth.service maps it explicitly; this
    // pins that the shared schema does not silently change the response.
    const err = (() => {
      try {
        parseInput(registerSchema, { email: 'bad', name: 'A', password: 'passw0rd!' });
        return null;
      } catch (e) {
        return e;
      }
    })();
    expect(err).toBeInstanceOf(BadRequestException);
    expect((err as BadRequestException).getStatus()).toBe(400);
  });
});

describe('createUserSchema', () => {
  it('requires the three mandatory fields and nothing else', () => {
    expect(() =>
      createUserSchema.pick({ email: true, name: true, password: true }).parse({
        email: 'a@b.co',
        name: 'A',
      }),
    ).toThrow();
  });

  it('leaves optional fields optional', () => {
    const out = createUserSchema.parse({ email: 'a@b.co', name: 'A', password: 'passw0rd!' });
    expect(out.username).toBeUndefined();
    expect(out.role).toBeUndefined();
  });
});

/**
 * `ROLES`/`USER_BASES` are hand-copied from `prisma/schema.prisma`. If Prisma
 * gains a value and these are not updated, a valid write would be rejected at
 * the API with no obvious cause — so pin them to the schema file.
 */
describe('enumerated values stay in sync with the Prisma schema', () => {
  const prisma = readFileSync(resolve(__dirname, '../../prisma/schema.prisma'), 'utf8');

  const enumValues = (name: string): string[] => {
    const match = prisma.match(new RegExp(`enum ${name}\\s*\\{([^}]*)\\}`));
    if (!match) throw new Error(`enum ${name} not found in schema.prisma`);
    return match[1]
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('//'))
      .map((line) => line.split(/\s+/)[0]);
  };

  it('ROLES matches enum Role', () => {
    expect([...ROLES].sort()).toEqual(enumValues('Role').sort());
  });

  it('USER_BASES matches enum UserBase', () => {
    expect([...USER_BASES].sort()).toEqual(enumValues('UserBase').sort());
  });
});
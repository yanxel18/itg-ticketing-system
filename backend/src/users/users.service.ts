import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { BCRYPT_ROUNDS } from '../auth/auth.service';
import { localizedBadRequest, localizedConflict, localizedNotFound } from '../common/localized-errors';
import { createUserSchema, emailSchema, nameSchema, parseField, parseInput, usernameSchema } from '../common/schemas';

/** Shared password policy (security audit v2 #5): minimum 8 characters. */
export function assertStrongPassword(password: string | undefined): void {
  if ((password ?? '').length < 8) {
    localizedBadRequest('PASSWORD_MIN');
  }
}

/**
 * User-facing fields for create/update (v2 #10 user management).
 * `base` values: JTY / CGTY / KKTY / MSTY / CCTY.
 */
export interface UserUpsertFields {
  email?: string;
  username?: string | null;
  name?: string;
  title?: string | null;
  base?: string;
  role?: string;
  active?: boolean;
  password?: string;
}

/**
 * Maps Prisma unique-constraint violations (P2002, e.g. concurrent creates
 * racing past the findUnique pre-checks) and FK restriction errors (P2003,
 * e.g. deleting a user referenced by tickets/comments) into clean HTTP errors.
 */
async function guardWrite<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (err: any) {
    if (err?.code === 'P2002') {
      const target: string[] = err?.meta?.target ?? [];
      const field = target.join(', ') || 'value';
      localizedConflict('FIELD_EXISTS', { field });
    }
    if (err?.code === 'P2003') {
      localizedConflict('USER_HAS_RECORDS');
    }
    throw err;
  }
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.user.findMany({ orderBy: { name: 'asc' } });
  }

  findAgents() {
    return this.prisma.user.findMany({
      where: { role: { in: ['ADMIN', 'AGENT'] }, active: true },
      orderBy: { name: 'asc' },
    });
  }

  async create(fields: UserUpsertFields) {
    // Runtime shape check (V4-5). `parseInput` (not zod's `.parse`) so a
    // failure still raises the localized BadRequestException callers expect.
    const parsed = parseInput(createUserSchema, fields);
    // Already trimmed and lowercased by `emailSchema`.
    const cleanEmail = parsed.email;
    const existing = await this.prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) localizedConflict('EMAIL_REGISTERED');
    // Taken from the parsed input, not `fields.username`: usernameSchema has
    // already trimmed it and rejected a blank one, which would otherwise store
    // `null` and produce an account that can never sign in.
    const username = parsed.username;
    const clash = await this.prisma.user.findUnique({ where: { username } });
    if (clash) localizedConflict('USERNAME_TAKEN');
    const passwordHash = await bcrypt.hash(parsed.password, BCRYPT_ROUNDS);
    return guardWrite(() =>
      this.prisma.user.create({
        data: {
          email: cleanEmail,
          username,
          name: parsed.name,
          title: fields.title ?? null,
          base: (fields.base as any) ?? 'JTY',
          role: (fields.role as any) ?? 'REQUESTER',
          passwordHash,
        },
      }),
    );
  }

  async update(id: string, data: UserUpsertFields) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) localizedNotFound('USER_NOT_FOUND', { id });
    const payload: any = {};
    if (data.email !== undefined) {
      // Field-level parse (V4-5): `update` is a partial patch, so the shared
      // single-field schema is used rather than a whole-object one.
      const cleanEmail = parseField(emailSchema, data.email);
      if (cleanEmail !== existing.email) {
        const clash = await this.prisma.user.findUnique({ where: { email: cleanEmail } });
        if (clash) localizedConflict('EMAIL_REGISTERED');
      }
      payload.email = cleanEmail;
    }
    if (data.username !== undefined) {
      // Rejected rather than normalised to `null`, as in `create`: a blank
      // username would lock the account out permanently, and the owner would
      // have no way to see why. Deactivating is how access is removed.
      const username = parseField(usernameSchema, data.username);
      if (username !== existing.username) {
        const clash = await this.prisma.user.findUnique({ where: { username } });
        if (clash) localizedConflict('USERNAME_TAKEN');
      }
      payload.username = username;
    }
    if (data.name !== undefined) {
      payload.name = parseField(nameSchema, data.name);
    }
    if (data.title !== undefined) payload.title = data.title;
    if (data.base !== undefined) payload.base = data.base;
    if (data.role !== undefined) payload.role = data.role;
    if (data.active !== undefined) payload.active = data.active;
    if (data.password) {
      assertStrongPassword(data.password);
      payload.passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    }
    return guardWrite(() => this.prisma.user.update({ where: { id }, data: payload }));
  }

  async remove(id: string) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) localizedNotFound('USER_NOT_FOUND', { id });
    await guardWrite(() => this.prisma.user.delete({ where: { id } }));
    return true;
  }
}
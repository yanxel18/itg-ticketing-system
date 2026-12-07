import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { BCRYPT_ROUNDS } from '../auth/auth.service';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Shared password policy (security audit v2 #5): minimum 8 characters. */
export function assertStrongPassword(password: string | undefined): void {
  if ((password ?? '').length < 8) {
    throw new BadRequestException('Password must be at least 8 characters');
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
      throw new ConflictException(`${field} already exists`);
    }
    if (err?.code === 'P2003') {
      throw new ConflictException(
        'User has related records (tickets, comments, or audit logs). Deactivate the account instead of deleting it.',
      );
    }
    throw err;
  }
}

/** Trim + empty-string normalization; blank username is treated as null. */
function normalizeUsername(username: string | null | undefined): string | null {
  if (username === undefined) return undefined as any;
  const clean = (username ?? '').trim();
  return clean === '' ? null : clean;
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
    const cleanEmail = (fields.email ?? '').trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      throw new BadRequestException('A valid email address is required');
    }
    assertStrongPassword(fields.password);
    if (!(fields.name ?? '').trim()) {
      throw new BadRequestException('Full name is required');
    }
    const existing = await this.prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) throw new ConflictException('Email already registered');
    const username = normalizeUsername(fields.username);
    if (username) {
      const clash = await this.prisma.user.findUnique({ where: { username } });
      if (clash) throw new ConflictException('Username already taken');
    }
    const passwordHash = await bcrypt.hash(fields.password!, BCRYPT_ROUNDS);
    return guardWrite(() =>
      this.prisma.user.create({
        data: {
          email: cleanEmail,
          username,
          name: fields.name!.trim(),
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
    if (!existing) throw new NotFoundException(`User ${id} not found`);
    const payload: any = {};
    if (data.email !== undefined) {
      const cleanEmail = data.email.trim().toLowerCase();
      if (!EMAIL_RE.test(cleanEmail)) {
        throw new BadRequestException('A valid email address is required');
      }
      if (cleanEmail !== existing.email) {
        const clash = await this.prisma.user.findUnique({ where: { email: cleanEmail } });
        if (clash) throw new ConflictException('Email already registered');
      }
      payload.email = cleanEmail;
    }
    if (data.username !== undefined) {
      const username = normalizeUsername(data.username);
      if (username && username !== existing.username) {
        const clash = await this.prisma.user.findUnique({ where: { username } });
        if (clash) throw new ConflictException('Username already taken');
      }
      payload.username = username;
    }
    if (data.name !== undefined) {
      if (!data.name.trim()) throw new BadRequestException('Full name is required');
      payload.name = data.name.trim();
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
    if (!existing) throw new NotFoundException(`User ${id} not found`);
    await guardWrite(() => this.prisma.user.delete({ where: { id } }));
    return true;
  }
}
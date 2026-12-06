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

  async create(email: string, name: string, password: string, role: string, title?: string) {
    const cleanEmail = (email ?? '').trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      throw new BadRequestException('A valid email address is required');
    }
    assertStrongPassword(password);
    const existing = await this.prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) throw new ConflictException('Email already registered');
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    return this.prisma.user.create({
      data: { email: cleanEmail, name, passwordHash, role: role as any, title },
    });
  }

  async update(id: string, data: { name?: string; role?: string; active?: boolean; title?: string; password?: string }) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`User ${id} not found`);
    const payload: any = { ...data };
    if (data.password) {
      assertStrongPassword(data.password);
      payload.passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
      delete payload.password;
    }
    return this.prisma.user.update({ where: { id }, data: payload });
  }

  async remove(id: string) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`User ${id} not found`);
    await this.prisma.user.delete({ where: { id } });
    return true;
  }
}
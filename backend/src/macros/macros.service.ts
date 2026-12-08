import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { localizedConflict, localizedNotFound } from '../common/localized-errors';

@Injectable()
export class MacrosService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.macro.findMany({ orderBy: { shortcut: 'asc' } });
  }

  async create(name: string, shortcut: string, body: string) {
    const existing = await this.prisma.macro.findUnique({ where: { shortcut } });
    if (existing) localizedConflict('MACRO_SHORTCUT_EXISTS', { shortcut });
    return this.prisma.macro.create({ data: { name, shortcut, body } });
  }

  async update(id: string, data: { name?: string; shortcut?: string; body?: string }) {
    const existing = await this.prisma.macro.findUnique({ where: { id } });
    if (!existing) localizedNotFound('MACRO_NOT_FOUND', { id });
    return this.prisma.macro.update({ where: { id }, data });
  }

  async remove(id: string) {
    const existing = await this.prisma.macro.findUnique({ where: { id } });
    if (!existing) localizedNotFound('MACRO_NOT_FOUND', { id });
    await this.prisma.macro.delete({ where: { id } });
    return true;
  }
}
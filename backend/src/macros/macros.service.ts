import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MacrosService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.macro.findMany({ orderBy: { shortcut: 'asc' } });
  }

  async create(name: string, shortcut: string, body: string) {
    const existing = await this.prisma.macro.findUnique({ where: { shortcut } });
    if (existing) throw new ConflictException(`Shortcut ${shortcut} already exists`);
    return this.prisma.macro.create({ data: { name, shortcut, body } });
  }

  async update(id: string, data: { name?: string; shortcut?: string; body?: string }) {
    const existing = await this.prisma.macro.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Macro ${id} not found`);
    return this.prisma.macro.update({ where: { id }, data });
  }

  async remove(id: string) {
    const existing = await this.prisma.macro.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Macro ${id} not found`);
    await this.prisma.macro.delete({ where: { id } });
    return true;
  }
}
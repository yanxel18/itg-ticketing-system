import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { GqlRoutingRule } from './routing.types';

@Injectable()
export class RoutingService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.routingRule.findMany({ orderBy: { category: 'asc' } });
  }

  async upsert(category: string, team: string, slaMinutes: number, assigneeId?: string) {
    const existing = await this.prisma.routingRule.findUnique({
      where: { category: category as any },
    });
    if (existing) {
      return this.prisma.routingRule.update({
        where: { category: category as any },
        data: { team, slaMinutes, assigneeId: assigneeId ?? null },
      });
    }
    return this.prisma.routingRule.create({
      data: { category: category as any, team, slaMinutes, assigneeId: assigneeId ?? null },
    });
  }

  async remove(id: string) {
    const existing = await this.prisma.routingRule.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Routing rule ${id} not found`);
    await this.prisma.routingRule.delete({ where: { id } });
    return true;
  }
}
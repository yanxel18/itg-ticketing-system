import { ObjectType, Field, ID } from '@nestjs/graphql';
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';
import { Module } from '@nestjs/common';
import { GqlCategory } from '../tickets/ticket.types';

@ObjectType()
export class GqlRoutingRule {
  @Field(() => ID)
  id: string;
  @Field(() => GqlCategory)
  category: GqlCategory;
  @Field()
  team: string;
  @Field({ nullable: true })
  assigneeId?: string | null;
  @Field()
  slaMinutes: number;
}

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

@Resolver(() => GqlRoutingRule)
export class RoutingResolver {
  constructor(private readonly routingService: RoutingService) {}

  @Query(() => [GqlRoutingRule], { name: 'routingRules' })
  @RequirePermissions(PERMISSIONS.ROUTING_READ)
  async routingRules() {
    return this.routingService.findAll();
  }

  @Mutation(() => GqlRoutingRule, { name: 'upsertRoutingRule' })
  @RequirePermissions(PERMISSIONS.ROUTING_MANAGE)
  async upsertRoutingRule(
    @Args('category', { type: () => GqlCategory }) category: GqlCategory,
    @Args('team', { type: () => String }) team: string,
    @Args('slaMinutes', { type: () => Number }) slaMinutes: number,
    @Args('assigneeId', { type: () => String, nullable: true }) assigneeId?: string,
  ) {
    return this.routingService.upsert(category, team, slaMinutes, assigneeId);
  }

  @Mutation(() => Boolean, { name: 'deleteRoutingRule' })
  @RequirePermissions(PERMISSIONS.ROUTING_MANAGE)
  async deleteRoutingRule(@Args('id', { type: () => ID }) id: string) {
    return this.routingService.remove(id);
  }
}

@Module({
  providers: [RoutingService, RoutingResolver],
  exports: [RoutingService],
})
export class RoutingModule {}
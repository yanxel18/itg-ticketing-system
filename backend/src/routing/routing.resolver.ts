import { Args, Mutation, Query, Resolver, ID } from '@nestjs/graphql';
import { GqlRoutingRule } from './routing.types';
import { RoutingService } from './routing.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';
import { GqlCategory } from '../tickets/ticket.types';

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
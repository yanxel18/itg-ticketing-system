import { Resolver, Query, Args, Int } from '@nestjs/graphql';
import { GqlAnalyticsSummary } from './analytics.types';
import { AnalyticsService } from './analytics.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';

@Resolver(() => GqlAnalyticsSummary)
export class AnalyticsResolver {
  constructor(private readonly analyticsService: AnalyticsService) {}

  /**
   * Aggregated ticket analytics for the dashboard (v2 #15b).
   * `rangeDays` controls the trend window (default 30, clamped to 1..365).
   */
  @Query(() => GqlAnalyticsSummary, { name: 'analytics' })
  @RequirePermissions(PERMISSIONS.ANALYTICS_READ)
  async analytics(@Args('rangeDays', { type: () => Int, nullable: true, defaultValue: 30 }) rangeDays: number) {
    return this.analyticsService.summary(rangeDays);
  }
}
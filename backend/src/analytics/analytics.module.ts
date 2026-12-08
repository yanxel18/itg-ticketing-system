import { Global, Module } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { AnalyticsResolver } from './analytics.resolver';

/**
 * Global so TicketsService can invalidate cached aggregates on write without
 * importing the module in every feature module (V3-7).
 */
@Global()
@Module({
  providers: [AnalyticsService, AnalyticsResolver],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
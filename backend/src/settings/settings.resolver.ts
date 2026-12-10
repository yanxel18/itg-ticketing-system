import { Args, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';
import { SettingsService } from './settings.service';
import { GqlSystemSettings } from './settings.types';

@Resolver()
export class SettingsResolver {
  constructor(private readonly settings: SettingsService) {}

  /**
   * No permission guard on purpose: every signed-in session needs the
   * horizon (KPI card, queue and kanban at-risk highlighting, breach-risk
   * view), not just admins. The global JWT guard still applies.
   */
  @Query(() => GqlSystemSettings, { name: 'systemSettings' })
  systemSettings(): Promise<GqlSystemSettings> {
    return this.settings.get();
  }

  @Mutation(() => GqlSystemSettings, { name: 'updateSystemSettings' })
  @RequirePermissions(PERMISSIONS.SYSTEM_SETTINGS_MANAGE)
  updateSystemSettings(
    @Args('slaAtRiskThresholdMinutes', { type: () => Int })
    slaAtRiskThresholdMinutes: number,
  ): Promise<GqlSystemSettings> {
    return this.settings.updateSlaAtRiskThreshold(slaAtRiskThresholdMinutes);
  }
}

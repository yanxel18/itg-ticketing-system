import { Field, Int, ObjectType } from '@nestjs/graphql';

/**
 * Org-wide system policy settings (V5-18). Mirrors the `SystemSettings`
 * singleton row; only the fields any signed-in session needs are exposed —
 * the KPI bar and the queue's at-risk highlighting read the horizon, and
 * only admins may change it.
 */
@ObjectType()
export class GqlSystemSettings {
  /**
   * SLA at-risk horizon in minutes: unresolved tickets whose remaining SLA is
   * at or below this value are highlighted as at-risk in the queue and kanban
   * and counted on the KPI bar / breach-risk view.
   */
  @Field(() => Int)
  slaAtRiskThresholdMinutes: number;
}

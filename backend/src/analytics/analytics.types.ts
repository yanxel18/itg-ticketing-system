import { ObjectType, Field, Int, Float } from '@nestjs/graphql';

/** One point of the created-vs-resolved trend line. */
@ObjectType()
export class GqlTrendPoint {
  @Field()
  day: string;
  @Field(() => Int)
  created: number;
  @Field(() => Int)
  resolved: number;
}

/** A slice of a donut/bar chart (status, priority, or category mix). */
@ObjectType()
export class GqlCountSlice {
  @Field()
  key: string;
  @Field(() => Int)
  count: number;
}

/** Per-agent workload snapshot. */
@ObjectType()
export class GqlAgentWorkload {
  @Field()
  agentId: string;
  @Field()
  name: string;
  @Field(() => Int)
  open: number;
  @Field(() => Int)
  resolvedOrClosed: number;
}

/** Resolution-time statistics derived from audit-log transition entries. */
@ObjectType()
export class GqlResolutionStats {
  @Field(() => Float)
  averageMinutes: number;
  @Field(() => Float)
  medianMinutes: number;
  @Field(() => Float)
  fastestMinutes: number;
  @Field(() => Float)
  slowestMinutes: number;
  /** Number of tickets included in the statistics. */
  @Field(() => Int)
  samples: number;
}

/** Full analytics payload for the dashboard (v2 #15b). */
@ObjectType()
export class GqlAnalyticsSummary {
  @Field(() => Int)
  total: number;
  @Field(() => Int)
  open: number;
  @Field(() => Int)
  inProgress: number;
  @Field(() => Int)
  resolved: number;
  @Field(() => Int)
  closed: number;
  /** Resolved-or-closed tickets that met their SLA target. */
  @Field(() => Int)
  slaMet: number;
  /** Resolved-or-closed tickets that missed their SLA target. */
  @Field(() => Int)
  slaBreached: number;
  @Field(() => [GqlCountSlice])
  byStatus: GqlCountSlice[];
  @Field(() => [GqlCountSlice])
  byPriority: GqlCountSlice[];
  @Field(() => [GqlCountSlice])
  byCategory: GqlCountSlice[];
  @Field(() => [GqlTrendPoint])
  trend: GqlTrendPoint[];
  @Field(() => [GqlAgentWorkload])
  agentWorkload: GqlAgentWorkload[];
  @Field(() => GqlResolutionStats)
  resolution: GqlResolutionStats;
}
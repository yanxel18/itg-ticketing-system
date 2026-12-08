import { gql } from '@apollo/client';
import { apolloClient } from '../client';
import {
  mapRoutingRule,
  toGqlCategory,
  type GqlRoutingRule,
} from '../mappers';
import type {
  RoutingRule,
  TicketCategory,
} from '../../types/ticketing';

// ---- Routing ----


export async function apiFetchRoutingRules(): Promise<RoutingRule[]> {
  const result = await apolloClient.query<{ routingRules: GqlRoutingRule[] }>({
    query: gql`
      query RoutingRules {
        routingRules { id category team assigneeId slaMinutes }
      }
    `,
  });
  return result.data!.routingRules.map(mapRoutingRule);
}

export async function apiUpsertRoutingRule(input: {
  category: TicketCategory;
  team: string;
  slaMinutes: number;
  assigneeId?: string | null;
}): Promise<void> {
  await apolloClient.mutate({
    mutation: gql`
      mutation UpsertRoutingRule($category: Category!, $team: String!, $slaMinutes: Float!, $assigneeId: String) {
        upsertRoutingRule(category: $category, team: $team, slaMinutes: $slaMinutes, assigneeId: $assigneeId) { id }
      }
    `,
    variables: {
      category: toGqlCategory(input.category),
      team: input.team,
      slaMinutes: input.slaMinutes,
      assigneeId: input.assigneeId ?? null,
    },
  });
}

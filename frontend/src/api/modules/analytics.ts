import { gql } from '@apollo/client';
import { apolloClient } from '../client';
import type {
  AnalyticsSummary,
} from '../../types/ticketing';

// ---- Analytics (v2 #15b) ----


const ANALYTICS_FIELDS = `
  total
  open
  inProgress
  resolved
  closed
  slaMet
  slaBreached
  byStatus { key count }
  byPriority { key count }
  byCategory { key count }
  trend { day created resolved }
  agentWorkload { agentId name open resolvedOrClosed }
  resolution { averageMinutes medianMinutes fastestMinutes slowestMinutes samples }
`;

export async function apiFetchAnalytics(rangeDays = 30): Promise<AnalyticsSummary> {
  const result = await apolloClient.query<{ analytics: AnalyticsSummary }>({
    query: gql`
      query Analytics($rangeDays: Int) {
        analytics(rangeDays: $rangeDays) { ${ANALYTICS_FIELDS} }
      }
    `,
    variables: { rangeDays },
  });
  return result.data!.analytics;
}

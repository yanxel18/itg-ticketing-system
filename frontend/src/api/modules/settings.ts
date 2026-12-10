import { gql } from '@apollo/client';
import { apolloClient } from '../client';

// ---- System policy settings (V5-18) ----

export interface GqlSystemSettings {
  slaAtRiskThresholdMinutes: number;
}

/**
 * Read is open to every signed-in session (the KPI bar and the queue's
 * at-risk highlighting need the horizon); write is admin-only server-side.
 */
export async function apiFetchSystemSettings(): Promise<GqlSystemSettings> {
  const result = await apolloClient.query<{ systemSettings: GqlSystemSettings }>({
    query: gql`
      query SystemSettings {
        systemSettings {
          slaAtRiskThresholdMinutes
        }
      }
    `,
    fetchPolicy: 'network-only',
  });
  return result.data!.systemSettings;
}

export async function apiUpdateSystemSettings(
  slaAtRiskThresholdMinutes: number,
): Promise<GqlSystemSettings> {
  const result = await apolloClient.mutate<{ updateSystemSettings: GqlSystemSettings }>({
    mutation: gql`
      mutation UpdateSystemSettings($slaAtRiskThresholdMinutes: Int!) {
        updateSystemSettings(slaAtRiskThresholdMinutes: $slaAtRiskThresholdMinutes) {
          slaAtRiskThresholdMinutes
        }
      }
    `,
    variables: { slaAtRiskThresholdMinutes },
  });
  return result.data!.updateSystemSettings;
}

import { gql } from '@apollo/client';
import { apolloClient } from '../client';
import {
  type GqlReferenceValue,
  type ReferenceKind,
} from '../mappers';

// ---- Reference data CRUD (v3 V3-4) ----


const REFERENCE_VALUE_FIELDS = `
  id
  kind
  key
  label
  sortOrder
  active
`;

export async function apiFetchReferenceValues(kind?: ReferenceKind): Promise<GqlReferenceValue[]> {
  const result = await apolloClient.query<{ referenceValues: GqlReferenceValue[] }>({
    query: gql`
      query ReferenceValues($kind: ReferenceKind) {
        referenceValues(kind: $kind) { ${REFERENCE_VALUE_FIELDS} }
      }
    `,
    variables: { kind: kind ?? null },
    fetchPolicy: 'network-only',
  });
  return result.data!.referenceValues;
}

export async function apiCreateReferenceValue(input: {
  kind: ReferenceKind;
  key: string;
  label?: string;
  sortOrder?: number;
}): Promise<GqlReferenceValue> {
  const result = await apolloClient.mutate<{ createReferenceValue: GqlReferenceValue }>({
    mutation: gql`
      mutation CreateReferenceValue($kind: ReferenceKind!, $key: String!, $label: String, $sortOrder: Int) {
        createReferenceValue(kind: $kind, key: $key, label: $label, sortOrder: $sortOrder) { ${REFERENCE_VALUE_FIELDS} }
      }
    `,
    variables: input,
  });
  return result.data!.createReferenceValue;
}

export async function apiUpdateReferenceValue(
  id: string,
  patch: { label?: string; sortOrder?: number; active?: boolean },
): Promise<GqlReferenceValue> {
  const result = await apolloClient.mutate<{ updateReferenceValue: GqlReferenceValue }>({
    mutation: gql`
      mutation UpdateReferenceValue($id: ID!, $label: String, $sortOrder: Int, $active: Boolean) {
        updateReferenceValue(id: $id, label: $label, sortOrder: $sortOrder, active: $active) { ${REFERENCE_VALUE_FIELDS} }
      }
    `,
    variables: { id, ...patch },
  });
  return result.data!.updateReferenceValue;
}

export async function apiArchiveReferenceValue(id: string): Promise<GqlReferenceValue> {
  const result = await apolloClient.mutate<{ archiveReferenceValue: GqlReferenceValue }>({
    mutation: gql`
      mutation ArchiveReferenceValue($id: ID!) {
        archiveReferenceValue(id: $id) { ${REFERENCE_VALUE_FIELDS} }
      }
    `,
    variables: { id },
  });
  return result.data!.archiveReferenceValue;
}

export async function apiRestoreReferenceValue(id: string): Promise<GqlReferenceValue> {
  const result = await apolloClient.mutate<{ restoreReferenceValue: GqlReferenceValue }>({
    mutation: gql`
      mutation RestoreReferenceValue($id: ID!) {
        restoreReferenceValue(id: $id) { ${REFERENCE_VALUE_FIELDS} }
      }
    `,
    variables: { id },
  });
  return result.data!.restoreReferenceValue;
}

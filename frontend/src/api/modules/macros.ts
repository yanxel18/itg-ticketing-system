import { gql } from '@apollo/client';
import { apolloClient } from '../client';
import {
  mapMacro,
  type GqlMacro,
} from '../mappers';
import type {
  ResponseMacro,
} from '../../types/ticketing';

// ---- Macros ----


export async function apiFetchMacros(): Promise<ResponseMacro[]> {
  const result = await apolloClient.query<{ macros: GqlMacro[] }>({
    query: gql`
      query Macros {
        macros { id name shortcut body }
      }
    `,
  });
  return result.data!.macros.map(mapMacro);
}

export async function apiCreateMacro(name: string, shortcut: string, body: string): Promise<void> {
  await apolloClient.mutate({
    mutation: gql`
      mutation CreateMacro($name: String!, $shortcut: String!, $body: String!) {
        createMacro(name: $name, shortcut: $shortcut, body: $body) { id }
      }
    `,
    variables: { name, shortcut, body },
  });
}

export async function apiUpdateMacro(
  id: string,
  patch: { name?: string; shortcut?: string; body?: string },
): Promise<void> {
  await apolloClient.mutate({
    mutation: gql`
      mutation UpdateMacro($id: ID!, $name: String, $shortcut: String, $body: String) {
        updateMacro(id: $id, name: $name, shortcut: $shortcut, body: $body) { id }
      }
    `,
    variables: { id, ...patch },
  });
}

export async function apiDeleteMacro(id: string): Promise<void> {
  await apolloClient.mutate({
    mutation: gql`
      mutation DeleteMacro($id: ID!) {
        deleteMacro(id: $id)
      }
    `,
    variables: { id },
  });
}

import { gql } from '@apollo/client';
import { apolloClient } from '../client';
import type {
  RoleGrantEntry,
  UserGrantInfo,
} from '../../types/ticketing';

// ---- Permissions overview (v2 #16 Settings page) ----


export async function apiFetchPermissionKeys(): Promise<string[]> {
  const result = await apolloClient.query<{ permissions: { key: string }[] }>({
    query: gql`
      query Permissions {
        permissions { key }
      }
    `,
  });
  return result.data!.permissions.map((p) => p.key);
}

export async function apiFetchRoleGrants(): Promise<RoleGrantEntry[]> {
  const result = await apolloClient.query<{ roleGrants: RoleGrantEntry[] }>({
    query: gql`
      query RoleGrants {
        roleGrants { role keys }
      }
    `,
  });
  return result.data!.roleGrants;
}

export async function apiFetchUserGrantOverview(): Promise<UserGrantInfo[]> {
  const result = await apolloClient.query<{ userGrantOverview: UserGrantInfo[] }>({
    query: gql`
      query UserGrantOverview {
        userGrantOverview { id name email role active grants }
      }
    `,
  });
  return result.data!.userGrantOverview;
}

export async function apiGrantPermission(userId: string, permissionKey: string): Promise<boolean> {
  const result = await apolloClient.mutate<{ grantPermission: boolean }>({
    mutation: gql`
      mutation GrantPermission($userId: String!, $permissionKey: String!) {
        grantPermission(userId: $userId, permissionKey: $permissionKey)
      }
    `,
    variables: { userId, permissionKey },
  });
  return result.data!.grantPermission;
}

export async function apiRevokePermission(userId: string, permissionKey: string): Promise<boolean> {
  const result = await apolloClient.mutate<{ revokePermission: boolean }>({
    mutation: gql`
      mutation RevokePermission($userId: String!, $permissionKey: String!) {
        revokePermission(userId: $userId, permissionKey: $permissionKey)
      }
    `,
    variables: { userId, permissionKey },
  });
  return result.data!.revokePermission;
}

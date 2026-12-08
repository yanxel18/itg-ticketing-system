import { gql } from '@apollo/client';
import { apolloClient } from '../client';
import {
  mapManagedUser,
  mapUser,
  toGqlRole,
  type GqlManagedUser,
  type GqlUser,
} from '../mappers';
import type {
  ManagedUser,
  UserProfile,
  UserUpsertInput,
} from '../../types/ticketing';

// ---- Users ----


export async function apiFetchAgents(): Promise<UserProfile[]> {
  const result = await apolloClient.query<{ agents: GqlUser[] }>({
    query: gql`
      query Agents {
        agents { id name email role title }
      }
    `,
  });
  return result.data!.agents.map(mapUser);
}

const MANAGED_USER_FIELDS = `
  id
  email
  username
  name
  title
  base
  role
  active
  createdAt
`;

export async function apiFetchUsers(): Promise<ManagedUser[]> {
  const result = await apolloClient.query<{ users: GqlManagedUser[] }>({
    query: gql`
      query Users {
        users { ${MANAGED_USER_FIELDS} }
      }
    `,
  });
  return result.data!.users.map(mapManagedUser);
}

export async function apiCreateUser(input: UserUpsertInput & { password: string }): Promise<ManagedUser> {
  const result = await apolloClient.mutate<{ createUser: GqlManagedUser }>({
    mutation: gql`
      mutation CreateUser($input: CreateUserInput!) {
        createUser(input: $input) { ${MANAGED_USER_FIELDS} }
      }
    `,
    variables: {
      input: {
        email: input.email,
        name: input.name,
        password: input.password,
        username: input.username ?? null,
        title: input.title ?? null,
        base: input.base ?? 'JTY',
        role: toGqlRole(input.role ?? 'requester'),
      },
    },
  });
  return mapManagedUser(result.data!.createUser);
}

export async function apiUpdateUser(id: string, patch: UserUpsertInput): Promise<ManagedUser> {
  const result = await apolloClient.mutate<{ updateUser: GqlManagedUser }>({
    mutation: gql`
      mutation UpdateUser($input: UpdateUserInput!) {
        updateUser(input: $input) { ${MANAGED_USER_FIELDS} }
      }
    `,
    variables: {
      input: {
        id,
        ...(patch.email !== undefined ? { email: patch.email } : {}),
        ...(patch.username !== undefined ? { username: patch.username } : {}),
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.base !== undefined ? { base: patch.base } : {}),
        ...(patch.role !== undefined ? { role: toGqlRole(patch.role) } : {}),
        ...(patch.active !== undefined ? { active: patch.active } : {}),
        ...(patch.password !== undefined ? { password: patch.password } : {}),
      },
    },
  });
  return mapManagedUser(result.data!.updateUser);
}

export async function apiDeleteUser(id: string): Promise<boolean> {
  const result = await apolloClient.mutate<{ deleteUser: boolean }>({
    mutation: gql`
      mutation DeleteUser($id: String!) {
        deleteUser(id: $id)
      }
    `,
    variables: { id },
  });
  return result.data!.deleteUser;
}

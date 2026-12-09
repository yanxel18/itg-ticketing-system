import { gql } from '@apollo/client';
import { apolloClient, setToken } from '../client';
import {
  mapUser,
  type GqlUser,
} from '../mappers';
import type {
  UserProfile,
} from '../../types/ticketing';

// ---- Auth ----


export interface LoginResponse {
  accessToken: string;
  user: GqlUser;
}

export async function apiLogin(username: string, password: string): Promise<UserProfile> {
  const result = await apolloClient.mutate<{ login: LoginResponse }>({
    mutation: gql`
      mutation Login($username: String!, $password: String!) {
        login(username: $username, password: $password) {
          accessToken
          user { id name email role title username base permissions }
        }
      }
    `,
    variables: { username, password },
  });
  const data = result.data!;
  setToken(data.login.accessToken);
  return mapUser(data.login.user);
}

export function apiLogout() {
  setToken(null);
}

export async function apiMe(): Promise<UserProfile | null> {
  const result = await apolloClient.query<{ me: GqlUser | null }>({
    query: gql`
      query Me {
        me { id name email role title username base permissions }
      }
    `,
  });
  const data = result.data!;
  return data.me ? mapUser(data.me) : null;
}

/** v2 #11: self-service password change for the signed-in user. */
export async function apiChangeMyPassword(currentPassword: string, newPassword: string): Promise<boolean> {
  const result = await apolloClient.mutate<{ changeMyPassword: boolean }>({
    mutation: gql`
      mutation ChangeMyPassword($currentPassword: String!, $newPassword: String!) {
        changeMyPassword(currentPassword: $currentPassword, newPassword: $newPassword)
      }
    `,
    variables: { currentPassword, newPassword },
  });
  return result.data!.changeMyPassword;
}

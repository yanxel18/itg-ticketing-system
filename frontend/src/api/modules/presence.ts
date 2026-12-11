import { gql } from '@apollo/client';
import { apolloClient } from '../client';

// ---- Presence (TODO_V6 #V6-4) ----

/**
 * Initial presence state: the IDs of every user with at least one live
 * WebSocket connection, sorted. The `presenceEvents` stream (see
 * `api/realtime.ts`) keeps the set current after this; the two together are
 * the whole client-side presence model.
 *
 * Presence is visible to every signed-in session by design (no permission
 * key guards the backend query — same reasoning as `systemSettings` and the
 * notification inbox), so this fetch is never permission-gated either.
 */
export async function apiFetchUsersOnline(): Promise<string[]> {
  const result = await apolloClient.query<{ usersOnline: string[] }>({
    query: gql`
      query UsersOnline {
        usersOnline
      }
    `,
  });
  return result.data!.usersOnline;
}
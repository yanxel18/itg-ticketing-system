import { gql } from '@apollo/client';
import { apolloClient } from '../client';

// ---- Subtasks ----


export async function apiAddSubtask(ticketId: string, title: string): Promise<void> {
  await apolloClient.mutate({
    mutation: gql`
      mutation AddSubtask($ticketId: ID!, $title: String!) {
        addSubtask(ticketId: $ticketId, title: $title) { id }
      }
    `,
    variables: { ticketId, title },
  });
}

export async function apiToggleSubtask(subtaskId: string, completed: boolean): Promise<void> {
  await apolloClient.mutate({
    mutation: gql`
      mutation ToggleSubtask($subtaskId: ID!, $completed: Boolean!) {
        toggleSubtask(subtaskId: $subtaskId, completed: $completed) { id completed }
      }
    `,
    variables: { subtaskId, completed },
  });
}

export async function apiRemoveSubtask(subtaskId: string): Promise<void> {
  await apolloClient.mutate({
    mutation: gql`
      mutation RemoveSubtask($subtaskId: ID!) {
        removeSubtask(subtaskId: $subtaskId)
      }
    `,
    variables: { subtaskId },
  });
}

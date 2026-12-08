import { gql } from '@apollo/client';
import { apolloClient } from '../client';

// ---- Comments ----


export async function apiAddComment(
  ticketId: string,
  body: string,
  isInternalNote: boolean,
): Promise<void> {
  await apolloClient.mutate({
    mutation: gql`
      mutation AddComment($ticketId: ID!, $body: String!, $visibility: CommentVisibility!) {
        addComment(ticketId: $ticketId, body: $body, visibility: $visibility) { id }
      }
    `,
    variables: {
      ticketId,
      body,
      visibility: isInternalNote ? 'INTERNAL' : 'PUBLIC',
    },
  });
}

export async function apiEditComment(commentId: string, body: string): Promise<void> {
  await apolloClient.mutate({
    mutation: gql`
      mutation EditComment($commentId: ID!, $body: String!) {
        editComment(commentId: $commentId, body: $body) { id edited }
      }
    `,
    variables: { commentId, body },
  });
}

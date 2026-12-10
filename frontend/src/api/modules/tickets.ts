import { gql } from '@apollo/client';
import { apolloClient } from '../client';
import {
  mapTicket,
  toGqlCategory,
  toGqlEnvironment,
  toGqlPriority,
  toGqlStatus,
  type GqlTicket,
} from '../mappers';
import type {
  EnterpriseTicket,
  Environment,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '../../types/ticketing';
import { TICKET_FIELDS } from '../ticketFields';

// ---- Tickets ----


export async function apiFetchTickets(): Promise<EnterpriseTicket[]> {
  const result = await apolloClient.query<{ tickets: GqlTicket[] }>({
    query: gql`
      query Tickets {
        tickets { ${TICKET_FIELDS} }
      }
    `,
  });
  return result.data!.tickets.map(mapTicket);
}

/**
 * Fetches one ticket by its server UUID (V6-2). The real-time event handler
 * refetches a single ticket instead of the whole list when an event targets a
 * ticket the client already holds; a rejected fetch (deleted, out of scope,
 * unreachable) leaves the caller's current row untouched.
 */
export async function apiFetchTicket(id: string): Promise<EnterpriseTicket> {
  const result = await apolloClient.query<{ ticket: GqlTicket }>({
    query: gql`
      query Ticket($id: ID!) {
        ticket(id: $id) { ${TICKET_FIELDS} }
      }
    `,
    variables: { id },
  });
  return mapTicket(result.data!.ticket);
}

export async function apiCreateTicket(input: {
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  environment: Environment;
  asset?: string;
  tags?: string[];
}): Promise<EnterpriseTicket> {
  const result = await apolloClient.mutate<{ createTicket: GqlTicket }>({
    mutation: gql`
      mutation CreateTicket($input: CreateTicketInput!) {
        createTicket(input: $input) { ${TICKET_FIELDS} }
      }
    `,
    variables: {
      input: {
        subject: input.subject,
        description: input.description,
        category: toGqlCategory(input.category),
        priority: toGqlPriority(input.priority),
        environment: toGqlEnvironment(input.environment),
        asset: input.asset,
        tags: input.tags ?? [],
      },
    },
  });
  return mapTicket(result.data!.createTicket);
}

export async function apiUpdateTicket(
  id: string,
  patch: {
    status?: TicketStatus;
    priority?: TicketPriority;
    assigneeId?: string | null;
    assignedTeam?: string;
    subject?: string;
    description?: string;
    resolutionNotes?: string;
    tags?: string[];
    slaRemainingMinutes?: number;
    category?: TicketCategory;
    environment?: Environment;
    asset?: string;
  },
): Promise<EnterpriseTicket> {
  const input: Record<string, unknown> = {};
  if (patch.status) input.status = toGqlStatus(patch.status);
  if (patch.priority) input.priority = toGqlPriority(patch.priority);
  if (patch.assigneeId !== undefined) input.assigneeId = patch.assigneeId;
  if (patch.assignedTeam !== undefined) input.assignedTeam = patch.assignedTeam;
  if (patch.subject !== undefined) input.subject = patch.subject;
  if (patch.description !== undefined) input.description = patch.description;
  if (patch.resolutionNotes !== undefined) input.resolutionNotes = patch.resolutionNotes;
  if (patch.tags !== undefined) input.tags = patch.tags;
  if (patch.slaRemainingMinutes !== undefined)
    input.slaRemainingMinutes = patch.slaRemainingMinutes;
  if (patch.category !== undefined) input.category = toGqlCategory(patch.category);
  if (patch.environment !== undefined) input.environment = toGqlEnvironment(patch.environment);
  if (patch.asset !== undefined) input.asset = patch.asset;

  const result = await apolloClient.mutate<{ updateTicket: GqlTicket }>({
    mutation: gql`
      mutation UpdateTicket($id: ID!, $input: UpdateTicketInput!) {
        updateTicket(id: $id, input: $input) { ${TICKET_FIELDS} }
      }
    `,
    variables: { id, input },
  });
  return mapTicket(result.data!.updateTicket);
}

export async function apiBulkUpdateTickets(
  ids: string[],
  patch: { status?: TicketStatus; priority?: TicketPriority },
): Promise<void> {
  const input: Record<string, unknown> = {};
  if (patch.status) input.status = toGqlStatus(patch.status);
  if (patch.priority) input.priority = toGqlPriority(patch.priority);
  await apolloClient.mutate({
    mutation: gql`
      mutation BulkUpdate($ids: [ID!]!, $input: UpdateTicketInput!) {
        bulkUpdateTickets(ids: $ids, input: $input)
      }
    `,
    variables: { ids, input },
  });
}

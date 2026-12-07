import { gql } from '@apollo/client';
import { apolloClient, setToken } from './client';
import {
  mapMacro,
  mapRoutingRule,
  mapTicket,
  mapUser,
  toGqlCategory,
  toGqlEnvironment,
  toGqlPriority,
  toGqlStatus,
  type GqlMacro,
  type GqlRoutingRule,
  type GqlTicket,
  type GqlUser,
} from './mappers';
import type {
  EnterpriseTicket,
  Environment,
  ResponseMacro,
  RoutingRule,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserProfile,
} from '../types/ticketing';

const TICKET_FIELDS = `
  id
  ticketNumber
  subject
  description
  status
  priority
  category
  environment
  assignedTeam
  asset
  slaTargetMinutes
  slaRemainingMinutes
  resolutionNotes
  tags
  requester { id name email role title }
  assignee { id name email role title }
  comments { id body visibility edited author { id name email role } createdAt }
  subtasks { id title completed assignee { id name email role } createdAt }
  auditLogs { id action actor { id name email role } createdAt }
  createdAt
  updatedAt
`;

// ---- Auth ----

export interface LoginResponse {
  accessToken: string;
  user: GqlUser;
}

export async function apiLogin(email: string, password: string): Promise<UserProfile> {
  const result = await apolloClient.mutate<{ login: LoginResponse }>({
    mutation: gql`
      mutation Login($email: String!, $password: String!) {
        login(email: $email, password: $password) {
          accessToken
          user { id name email role title }
        }
      }
    `,
    variables: { email, password },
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
        me { id name email role title }
      }
    `,
  });
  const data = result.data!;
  return data.me ? mapUser(data.me) : null;
}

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

// ---- Routing ----

export async function apiFetchRoutingRules(): Promise<RoutingRule[]> {
  const result = await apolloClient.query<{ routingRules: GqlRoutingRule[] }>({
    query: gql`
      query RoutingRules {
        routingRules { id category team assigneeId slaMinutes }
      }
    `,
  });
  return result.data!.routingRules.map(mapRoutingRule);
}

export async function apiUpsertRoutingRule(input: {
  category: TicketCategory;
  team: string;
  slaMinutes: number;
  assigneeId?: string | null;
}): Promise<void> {
  await apolloClient.mutate({
    mutation: gql`
      mutation UpsertRoutingRule($category: Category!, $team: String!, $slaMinutes: Float!, $assigneeId: String) {
        upsertRoutingRule(category: $category, team: $team, slaMinutes: $slaMinutes, assigneeId: $assigneeId) { id }
      }
    `,
    variables: {
      category: toGqlCategory(input.category),
      team: input.team,
      slaMinutes: input.slaMinutes,
      assigneeId: input.assigneeId ?? null,
    },
  });
}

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
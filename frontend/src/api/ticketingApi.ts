import { gql } from '@apollo/client';
import { apolloClient, setToken } from './client';
import {
  mapMacro,
  mapManagedUser,
  mapRoutingRule,
  mapTicket,
  mapUser,
  toGqlCategory,
  toGqlEnvironment,
  toGqlPriority,
  toGqlRole,
  toGqlStatus,
  type GqlMacro,
  type GqlManagedUser,
  type GqlReferenceValue,
  type GqlRoutingRule,
  type GqlTicket,
  type GqlUser,
  type ReferenceKind,
} from './mappers';
import type {
  AnalyticsSummary,
  EmailMessage,
  EmailTemplate,
  EnterpriseTicket,
  Environment,
  ManagedUser,
  ResponseMacro,
  RoleGrantEntry,
  RoutingRule,
  SmtpSettings,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserProfile,
  UserGrantInfo,
  UserUpsertInput,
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
          user { id name email role title username base }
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
        me { id name email role title username base }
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

// ---- Email notifications (v2 #9) ----

const SMTP_FIELDS = `
  host
  port
  secure
  user
  hasPassword
  fromEmail
  fromName
`;

const EMAIL_TEMPLATE_FIELDS = `
  id
  eventKey
  name
  subject
  body
  enabled
`;

export async function apiFetchSmtpSettings(): Promise<SmtpSettings> {
  const result = await apolloClient.query<{ smtpSettings: SmtpSettings }>({
    query: gql`
      query SmtpSettings {
        smtpSettings { ${SMTP_FIELDS} }
      }
    `,
  });
  return result.data!.smtpSettings;
}

export async function apiUpdateSmtpSettings(input: {
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
  /** Empty string clears the stored password; omit to keep the current one. */
  password?: string;
  fromEmail?: string;
  fromName?: string;
}): Promise<SmtpSettings> {
  const result = await apolloClient.mutate<{ updateSmtpSettings: SmtpSettings }>({
    mutation: gql`
      mutation UpdateSmtpSettings($host: String, $port: Float, $secure: Boolean, $user: String, $password: String, $fromEmail: String, $fromName: String) {
        updateSmtpSettings(host: $host, port: $port, secure: $secure, user: $user, password: $password, fromEmail: $fromEmail, fromName: $fromName) { ${SMTP_FIELDS} }
      }
    `,
    variables: {
      host: input.host,
      port: input.port,
      secure: input.secure,
      user: input.user,
      password: input.password,
      fromEmail: input.fromEmail,
      fromName: input.fromName,
    },
  });
  return result.data!.updateSmtpSettings;
}

export async function apiFetchEmailTemplates(): Promise<EmailTemplate[]> {
  const result = await apolloClient.query<{ emailTemplates: EmailTemplate[] }>({
    query: gql`
      query EmailTemplates {
        emailTemplates { ${EMAIL_TEMPLATE_FIELDS} }
      }
    `,
  });
  return result.data!.emailTemplates;
}

export async function apiUpdateEmailTemplate(
  id: string,
  patch: { subject?: string; body?: string; enabled?: boolean },
): Promise<EmailTemplate> {
  const result = await apolloClient.mutate<{ updateEmailTemplate: EmailTemplate }>({
    mutation: gql`
      mutation UpdateEmailTemplate($id: ID!, $subject: String, $body: String, $enabled: Boolean) {
        updateEmailTemplate(id: $id, subject: $subject, body: $body, enabled: $enabled) { ${EMAIL_TEMPLATE_FIELDS} }
      }
    `,
    variables: { id, ...patch },
  });
  return result.data!.updateEmailTemplate;
}

export async function apiFetchEmailOutbox(limit = 50): Promise<EmailMessage[]> {
  const result = await apolloClient.query<{ emailOutbox: EmailMessage[] }>({
    query: gql`
      query EmailOutbox($limit: Float) {
        emailOutbox(limit: $limit) {
          id
          eventKey
          ticketId
          to
          subject
          body
          status
          error
          createdAt
        }
      }
    `,
    variables: { limit },
  });
  return result.data!.emailOutbox;
}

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

// ---- Analytics (v2 #15b) ----

const ANALYTICS_FIELDS = `
  total
  open
  inProgress
  resolved
  closed
  slaMet
  slaBreached
  byStatus { key count }
  byPriority { key count }
  byCategory { key count }
  trend { day created resolved }
  agentWorkload { agentId name open resolvedOrClosed }
  resolution { averageMinutes medianMinutes fastestMinutes slowestMinutes samples }
`;

export async function apiFetchAnalytics(rangeDays = 30): Promise<AnalyticsSummary> {
  const result = await apolloClient.query<{ analytics: AnalyticsSummary }>({
    query: gql`
      query Analytics($rangeDays: Int) {
        analytics(rangeDays: $rangeDays) { ${ANALYTICS_FIELDS} }
      }
    `,
    variables: { rangeDays },
  });
  return result.data!.analytics;
}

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

// ---- Full-text search via Elasticsearch (v3 V3-5) ----

export interface SearchHit {
  id: string;
  type: string;
  ticketId?: string | null;
  title: string;
  snippet: string;
  ref: string;
  status?: string | null;
  priority?: string | null;
  category?: string | null;
  requesterName?: string | null;
  assigneeName?: string | null;
  score: number;
}

/**
 * ES-backed full-text search. Returns null when Elasticsearch is unavailable
 * or errors, so callers can fall back to DB `contains` filtering.
 */
export async function apiSearch(query: string, size = 20): Promise<SearchHit[] | null> {
  try {
    const result = await apolloClient.query<{ search: SearchHit[] }>({
      query: gql`
        query FullTextSearch($query: String!, $size: Int) {
          search(query: $query, size: $size) {
            id type ticketId title snippet ref status priority category requesterName assigneeName score
          }
        }
      `,
      variables: { query, size },
      fetchPolicy: 'network-only',
    });
    return result.data!.search;
  } catch {
    return null;
  }
}

/** Admin-only: rebuild the Elasticsearch index from Postgres. */
export async function apiReindexSearch(): Promise<number> {
  const result = await apolloClient.mutate<{ reindexSearch: number }>({
    mutation: gql`
      mutation ReindexSearch {
        reindexSearch
      }
    `,
  });
  return result.data!.reindexSearch;
}
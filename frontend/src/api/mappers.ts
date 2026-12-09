import type {
  AuditLogEntry,
  EnterpriseTicket,
  Environment,
  ManagedUser,
  ResponseMacro,
  RoutingRule,
  SubtaskItem,
  TicketCategory,
  TicketComment,
  TicketPriority,
  TicketStatus,
  UserBase,
  UserProfile,
} from '../types/ticketing';
import i18n from '../i18n';
import { localizeDemoText } from '../i18n/demoContent';

// ---- GraphQL enum <-> frontend enum mapping ----

const STATUS_MAP: Record<string, TicketStatus> = {
  OPEN: 'open',
  IN_PROGRESS: 'in_progress',
  PENDING_CUSTOMER: 'pending_customer',
  ESCALATED: 'escalated',
  RESOLVED: 'resolved',
  CLOSED: 'closed',
};

const STATUS_REVERSE: Record<TicketStatus, string> = {
  open: 'OPEN',
  in_progress: 'IN_PROGRESS',
  pending_customer: 'PENDING_CUSTOMER',
  escalated: 'ESCALATED',
  resolved: 'RESOLVED',
  closed: 'CLOSED',
};

const PRIORITY_MAP: Record<string, TicketPriority> = {
  CRITICAL: 'critical',
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low',
};

const PRIORITY_REVERSE: Record<TicketPriority, string> = {
  critical: 'CRITICAL',
  high: 'HIGH',
  medium: 'MEDIUM',
  low: 'LOW',
};

export const CATEGORY_MAP: Record<string, TicketCategory> = {
  INFRASTRUCTURE_CLOUD: 'Infrastructure & Cloud',
  IDENTITY_IAM: 'Identity & IAM',
  NETWORK_VPN: 'Network & VPN',
  ENDPOINT_HARDWARE: 'Endpoint Hardware',
  ENTERPRISE_SAAS: 'Enterprise SaaS',
  SECURITY_INCIDENT: 'Security Incident',
};

const CATEGORY_REVERSE: Record<TicketCategory, string> = {
  'Infrastructure & Cloud': 'INFRASTRUCTURE_CLOUD',
  'Identity & IAM': 'IDENTITY_IAM',
  'Network & VPN': 'NETWORK_VPN',
  'Endpoint Hardware': 'ENDPOINT_HARDWARE',
  'Enterprise SaaS': 'ENTERPRISE_SAAS',
  'Security Incident': 'SECURITY_INCIDENT',
};

const ENV_MAP: Record<string, Environment> = {
  PRODUCTION: 'Production',
  STAGING: 'Staging',
  CORPORATE_HQ: 'Corporate HQ',
  REMOTE: 'Remote',
};

const ENV_REVERSE: Record<Environment, string> = {
  Production: 'PRODUCTION',
  Staging: 'STAGING',
  'Corporate HQ': 'CORPORATE_HQ',
  Remote: 'REMOTE',
};

const ROLE_MAP: Record<string, UserProfile['role']> = {
  ADMIN: 'admin',
  AGENT: 'agent',
  REQUESTER: 'requester',
};

export const toGqlStatus = (s: TicketStatus) => STATUS_REVERSE[s];
export const toGqlPriority = (p: TicketPriority) => PRIORITY_REVERSE[p];
export const toGqlCategory = (c: TicketCategory) => CATEGORY_REVERSE[c];
export const toGqlEnvironment = (e: Environment) => ENV_REVERSE[e];

const initialsOf = (name: string) =>
  name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || '??';

export interface GqlUser {
  id: string;
  name: string;
  email: string;
  role: string;
  title?: string | null;
  username?: string | null;
  base?: string | null;
  permissions: string[];
}

export function mapUser(u: GqlUser | null | undefined): UserProfile {
  if (!u) {
    return {
      id: 'unknown',
      name: 'Unassigned',
      email: '',
      role: 'agent',
      department: 'Unspecified',
      avatarInitials: '??',
      onlineStatus: 'offline',
    };
  }
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: ROLE_MAP[u.role] ?? 'requester',
    department: u.title ?? 'Unspecified',
    avatarInitials: initialsOf(u.name),
    onlineStatus: 'online',
    username: u.username ?? null,
    base: u.base ?? null,
    permissions: u.permissions,
  };
}

export interface GqlManagedUser {
  id: string;
  email: string;
  username?: string | null;
  name: string;
  title?: string | null;
  base: string;
  role: string;
  active: boolean;
  createdAt: string;
}

export function mapManagedUser(u: GqlManagedUser): ManagedUser {
  return {
    id: u.id,
    email: u.email,
    username: u.username ?? null,
    name: u.name,
    title: u.title ?? null,
    base: (u.base as UserBase) ?? 'JTY',
    role: ROLE_MAP[u.role] ?? 'requester',
    active: u.active,
    createdAt: u.createdAt,
  };
}

export const toGqlRole = (r: UserProfile['role']) =>
  ({ admin: 'ADMIN', agent: 'AGENT', requester: 'REQUESTER' } as const)[r];

export interface GqlComment {
  id: string;
  body: string;
  visibility: 'PUBLIC' | 'INTERNAL';
  edited: boolean;
  author: GqlUser;
  createdAt: string;
}

export interface GqlSubtask {
  id: string;
  title: string;
  completed: boolean;
  assignee?: GqlUser | null;
  createdAt: string;
}

export interface GqlAuditLog {
  id: string;
  action: string;
  actor: GqlUser;
  createdAt: string;
}

export interface GqlTicket {
  id: string;
  ticketNumber: string;
  subject: string;
  description: string;
  status: string;
  priority: string;
  category: string;
  environment: string;
  assignedTeam?: string | null;
  asset?: string | null;
  slaTargetMinutes: number;
  slaRemainingMinutes: number;
  resolutionNotes?: string | null;
  tags: string[];
  requester: GqlUser;
  assignee?: GqlUser | null;
  comments: GqlComment[];
  subtasks: GqlSubtask[];
  auditLogs: GqlAuditLog[];
  createdAt: string;
  updatedAt: string;
}

export function mapTicket(t: GqlTicket): EnterpriseTicket {
  return {
    id: t.ticketNumber || t.id,
    // Mutations address tickets by their server UUID, not the display number.
    serverId: t.id,
    subject: localizeDemoText(t.subject, i18n.language),
    description: localizeDemoText(t.description, i18n.language),
    status: STATUS_MAP[t.status] ?? 'open',
    priority: PRIORITY_MAP[t.priority] ?? 'medium',
    category: CATEGORY_MAP[t.category] ?? 'Enterprise SaaS',
    requester: mapUser(t.requester),
    assigneeId: t.assignee?.id ?? null,
    assignedTeam: t.assignedTeam ?? 'Unassigned',
    environment: ENV_MAP[t.environment] ?? 'Production',
    affectedAssetId: t.asset ?? 'UNASSIGNED',
    slaTargetMinutes: t.slaTargetMinutes,
    slaRemainingMinutes: t.slaRemainingMinutes,
    tags: t.tags ?? [],
    subtasks: (t.subtasks ?? []).map(
      (s): SubtaskItem => ({
        id: s.id,
        title: s.title,
        completed: s.completed,
        assigneeName: s.assignee?.name ?? 'Unassigned',
      }),
    ),
    comments: (t.comments ?? []).map(
      (c): TicketComment => ({
        id: c.id,
        ticketId: t.id,
        authorId: c.author?.id ?? '',
        authorName: c.author?.name ?? 'Unknown',
        authorRole: ROLE_MAP[c.author?.role] ?? 'agent',
        isInternalNote: c.visibility === 'INTERNAL',
        body: c.body,
        createdAt: c.createdAt,
        editedAt: c.edited ? c.createdAt : undefined,
      }),
    ),
    auditLogs: (t.auditLogs ?? []).map(
      (a): AuditLogEntry => ({
        id: a.id,
        timestamp: a.createdAt,
        actorName: a.actor?.name ?? 'System',
        actionSummary: a.action,
      }),
    ),
    resolutionNotes: t.resolutionNotes ?? '',
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

export interface GqlMacro {
  id: string;
  name: string;
  shortcut: string;
  body: string;
}

export function mapMacro(m: GqlMacro): ResponseMacro {
  return {
    id: m.id,
    title: m.name,
    shortcut: m.shortcut,
    bodyTemplate: m.body,
  };
}

export interface GqlRoutingRule {
  id: string;
  category: string;
  team: string;
  assigneeId?: string | null;
  slaMinutes: number;
}

// ---- Reference data (V3-4) ----

export type ReferenceKind = 'TICKET_STATUS' | 'TICKET_PRIORITY' | 'CATEGORY' | 'ENVIRONMENT';

export interface GqlReferenceValue {
  id: string;
  kind: ReferenceKind;
  key: string;
  label: string;
  sortOrder: number;
  active: boolean;
}

export function mapRoutingRule(r: GqlRoutingRule): RoutingRule {
  return {
    id: r.id,
    category: CATEGORY_MAP[r.category] ?? 'Enterprise SaaS',
    team: r.team,
    assigneeId: r.assigneeId ?? null,
    slaTargetMinutes: r.slaMinutes,
  };
}
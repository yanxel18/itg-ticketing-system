export type TicketStatus = 'open' | 'in_progress' | 'pending_customer' | 'escalated' | 'resolved' | 'closed';
export type TicketPriority = 'critical' | 'high' | 'medium' | 'low';
export type TicketCategory =
  | 'Infrastructure & Cloud'
  | 'Identity & IAM'
  | 'Network & VPN'
  | 'Endpoint Hardware'
  | 'Enterprise SaaS'
  | 'Security Incident';

export type UserRole = 'admin' | 'agent' | 'requester';
export type Environment = 'Production' | 'Staging' | 'Corporate HQ' | 'Remote';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  avatarInitials: string;
  onlineStatus: 'online' | 'busy' | 'offline';
  /** GID-format username (e.g. jt0191340); present for API-backed sessions. */
  username?: string | null;
  /** Business unit base (JTY/CGTY/KKTY/MSTY/CCTY); API-backed sessions only. */
  base?: string | null;
  /**
   * Server-computed effective permissions (role baseline + explicit grants).
   * Present for API-backed sessions; the offline seed user has none, and
   * consumers treat a missing list as "no server truth" (demo mode), never
   * as "no permissions".
   */
  permissions?: string[];
}

/** Business unit bases (v2 #10 user management). */
export const USER_BASES = ['JTY', 'CGTY', 'KKTY', 'MSTY', 'CCTY'] as const;
export type UserBase = (typeof USER_BASES)[number];

/** Full user account row (v2 #10 user management admin views). */
export interface ManagedUser {
  id: string;
  email: string;
  /** GID-format username (e.g. jt0191340). Format is not enforced. */
  username: string | null;
  name: string;
  title: string | null;
  base: UserBase;
  role: UserRole;
  active: boolean;
  createdAt: string;
}

/** Fields accepted when creating or updating a managed user. */
export interface UserUpsertInput {
  email?: string;
  username?: string | null;
  name?: string;
  title?: string | null;
  base?: UserBase;
  role?: UserRole;
  active?: boolean;
  password?: string;
}

export interface TicketComment {
  id: string;
  ticketId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  isInternalNote: boolean;
  body: string;
  createdAt: string;
  editedAt?: string;
}

export interface SubtaskItem {
  id: string;
  title: string;
  completed: boolean;
  assigneeName: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actionSummary: string;
}

export interface EnterpriseTicket {
  id: string;
  /** Server-side UUID used for API mutations (differs from `id` when the
   * ticket came from the backend, where `id` is the display number). */
  serverId?: string;
  subject: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  category: TicketCategory;
  requester: UserProfile;
  assigneeId: string | null;
  assignedTeam: string;
  environment: Environment;
  affectedAssetId: string;
  slaTargetMinutes: number;
  slaRemainingMinutes: number;
  tags: string[];
  subtasks: SubtaskItem[];
  comments: TicketComment[];
  auditLogs: AuditLogEntry[];
  resolutionNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResponseMacro {
  id: string;
  title: string;
  shortcut: string;
  targetStatus?: TicketStatus;
  bodyTemplate: string;
}

export interface RoutingRule {
  id: string;
  category: TicketCategory;
  team: string;
  assigneeId: string | null;
  slaTargetMinutes: number;
}

/** v2 #9: email notification settings (SMTP password never leaves the server). */
export interface SmtpSettings {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  hasPassword: boolean;
  fromEmail: string;
  fromName: string;
}

export interface EmailTemplate {
  id: string;
  eventKey: string;
  name: string;
  subject: string;
  body: string;
  enabled: boolean;
}

export interface EmailMessage {
  id: string;
  eventKey: string;
  ticketId: string | null;
  to: string;
  subject: string;
  body: string;
  status: 'SENT' | 'FAILED';
  error: string | null;
  createdAt: string;
}

/** v2 #16: baseline permission grants per role (Settings → Permissions). */
export interface RoleGrantEntry {
  role: string;
  keys: string[];
}

/** v2 #16: a user's row in the Settings → Permissions overview. */
export interface UserGrantInfo {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  grants: string[];
}

/** v2 #15b: one day of the created-vs-resolved trend line. */
export interface AnalyticsTrendPoint {
  day: string;
  created: number;
  resolved: number;
}

/** v2 #15b: a status/priority/category slice. */
export interface AnalyticsSlice {
  key: string;
  count: number;
}

/** v2 #15b: per-agent workload row. */
export interface AnalyticsAgentWorkload {
  agentId: string;
  name: string;
  open: number;
  resolvedOrClosed: number;
}

/** v2 #15b: resolution-time statistics (minutes). */
export interface AnalyticsResolutionStats {
  averageMinutes: number;
  medianMinutes: number;
  fastestMinutes: number;
  slowestMinutes: number;
  samples: number;
}

/** v2 #15b: full analytics payload for the dashboard. */
export interface AnalyticsSummary {
  total: number;
  open: number;
  inProgress: number;
  resolved: number;
  closed: number;
  slaMet: number;
  slaBreached: number;
  byStatus: AnalyticsSlice[];
  byPriority: AnalyticsSlice[];
  byCategory: AnalyticsSlice[];
  trend: AnalyticsTrendPoint[];
  agentWorkload: AnalyticsAgentWorkload[];
  resolution: AnalyticsResolutionStats;
}

export type ViewKey = 'all' | 'my_queue' | 'sla_risk' | 'kanban' | 'analytics' | 'users' | 'profile' | 'admin' | 'email' | 'settings' | 'notifications' | 'changelog';

/**
 * Settings sub-pages. Lives in the store (not local component state) since
 * V5-17: search results deep-link into specific sub-pages (macros, routing,
 * reference data), so the selection outlives a view switch.
 */
export type SettingsSubPage =
  | 'general'
  | 'users'
  | 'permissions'
  | 'reference'
  | 'routing'
  | 'macros'
  | 'email';

export interface Toast {
  id: string;
  message: string;
  tone: 'success' | 'info' | 'error';
}

export const STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  pending_customer: 'Pending Customer',
  escalated: 'Escalated',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const CATEGORIES: TicketCategory[] = [
  'Infrastructure & Cloud',
  'Identity & IAM',
  'Network & VPN',
  'Endpoint Hardware',
  'Enterprise SaaS',
  'Security Incident',
];

export const ENVIRONMENTS: Environment[] = ['Production', 'Staging', 'Corporate HQ', 'Remote'];

export const PRIORITIES: TicketPriority[] = ['critical', 'high', 'medium', 'low'];

export const STATUSES: TicketStatus[] = ['open', 'in_progress', 'pending_customer', 'escalated', 'resolved', 'closed'];
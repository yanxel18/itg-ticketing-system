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

export type ViewKey = 'all' | 'my_queue' | 'sla_risk' | 'kanban' | 'admin' | 'changelog';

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
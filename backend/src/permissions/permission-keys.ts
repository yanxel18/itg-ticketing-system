/**
 * Canonical permission keys for the ticketing system.
 * Roles get baseline grants; individual users can be granted extra
 * permissions on top of their role via PermissionAssignment.
 */
export const PERMISSIONS = {
  // Tickets
  TICKET_READ: 'ticket.read',
  TICKET_CREATE: 'ticket.create',
  TICKET_UPDATE: 'ticket.update',
  TICKET_ASSIGN: 'ticket.assign',
  TICKET_DELETE: 'ticket.delete',
  TICKET_BULK_UPDATE: 'ticket.bulkUpdate',
  // Comments
  COMMENT_CREATE: 'comment.create',
  COMMENT_EDIT_OWN: 'comment.editOwn',
  COMMENT_EDIT_ANY: 'comment.editAny',
  COMMENT_DELETE_ANY: 'comment.deleteAny',
  COMMENT_READ_INTERNAL: 'comment.readInternal',
  // Subtasks
  SUBTASK_MANAGE: 'subtask.manage',
  // Macros
  MACRO_READ: 'macro.read',
  MACRO_MANAGE: 'macro.manage',
  // Routing / admin
  ROUTING_READ: 'routing.read',
  ROUTING_MANAGE: 'routing.manage',
  USER_MANAGE: 'user.manage',
  PERMISSION_MANAGE: 'permission.manage',
  AUDIT_READ: 'audit.read',
  // Email notifications (v2 #9)
  EMAIL_SETTINGS_MANAGE: 'email.settingsManage',
  EMAIL_OUTBOX_READ: 'email.outboxRead',
  // Analytics dashboard (v2 #15b)
  ANALYTICS_READ: 'analytics.read',
  // Reference data CRUD (V3-4)
  REFERENCE_READ: 'reference.read',
  REFERENCE_MANAGE: 'reference.manage',
  // System policy settings (V5-18): org-wide values like the SLA at-risk
  // horizon. Read is open to every signed-in session; manage is admin-only.
  SYSTEM_SETTINGS_MANAGE: 'system.settingsManage',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** Baseline grants per role. */
export const ROLE_PERMISSIONS: Record<string, PermissionKey[]> = {
  ADMIN: Object.values(PERMISSIONS),
  AGENT: [
    PERMISSIONS.TICKET_READ,
    PERMISSIONS.TICKET_CREATE,
    PERMISSIONS.TICKET_UPDATE,
    PERMISSIONS.TICKET_ASSIGN,
    PERMISSIONS.TICKET_BULK_UPDATE,
    PERMISSIONS.COMMENT_CREATE,
    PERMISSIONS.COMMENT_EDIT_OWN,
    PERMISSIONS.COMMENT_READ_INTERNAL,
    PERMISSIONS.SUBTASK_MANAGE,
    PERMISSIONS.MACRO_READ,
    PERMISSIONS.ROUTING_READ,
    PERMISSIONS.AUDIT_READ,
    PERMISSIONS.ANALYTICS_READ,
    PERMISSIONS.REFERENCE_READ,
  ],
  REQUESTER: [
    PERMISSIONS.TICKET_READ,
    PERMISSIONS.TICKET_CREATE,
    PERMISSIONS.COMMENT_CREATE,
    PERMISSIONS.COMMENT_EDIT_OWN,
    PERMISSIONS.MACRO_READ,
    PERMISSIONS.REFERENCE_READ,
  ],
};
/**
 * The ticket field selection shared by every operation that returns a
 * ticket. Kept separate so the per-domain API modules can import it
 * without importing each other.
 */
export const TICKET_FIELDS = `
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
  requester { id name email role title base }
  assignee { id name email role title }
  comments { id body visibility edited author { id name email role } createdAt }
  subtasks { id title completed assignee { id name email role } createdAt }
  auditLogs { id action actor { id name email role } createdAt }
  createdAt
  updatedAt
`;

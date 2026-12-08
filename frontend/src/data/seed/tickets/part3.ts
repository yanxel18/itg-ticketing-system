import type { EnterpriseTicket } from '../../../types/ticketing';

import { REQUESTER_ENG, REQUESTER_FINANCE } from '../agents';
import { minutesAgo } from '../time';

export const TICKETS_3: EnterpriseTicket[] = [
  {
    id: 'INC-4104',
    subject: 'MacBook Pro M3 Max Kernel Panic After macOS Endpoint Agent Update',
    description:
      'Multiple M3 Max laptops panic-looping after endpoint agent pushed version 8.2.1. Panic log references kext conflict with the new system extension.',
    status: 'pending_customer',
    priority: 'medium',
    category: 'Endpoint Hardware',
    requester: REQUESTER_ENG,
    assigneeId: null,
    assignedTeam: 'Endpoint Services',
    environment: 'Remote',
    affectedAssetId: 'MBP-ENG-309',
    slaTargetMinutes: 240,
    slaRemainingMinutes: 210,
    tags: ['macos', 'kernel-panic', 'endpoint-agent'],
    subtasks: [
      { id: 'st-10', title: 'Collect panic logs from affected devices', completed: false, assigneeName: 'Endpoint Services' },
    ],
    comments: [
      {
        id: 'cm-9',
        ticketId: 'INC-4104',
        authorId: 'usr-dan',
        authorName: 'Daniel Okafor',
        authorRole: 'Requester',
        isInternalNote: false,
        body: 'Can you confirm whether agent 8.2.0 is safe to keep installed while waiting for a fix?',
        createdAt: minutesAgo(300),
      },
    ],
    auditLogs: [
      { id: 'al-10', timestamp: minutesAgo(320), actorName: 'Daniel Okafor', actionSummary: 'Created ticket via Service Portal' },
      { id: 'al-11', timestamp: minutesAgo(295), actorName: 'System', actionSummary: 'Status changed Open → Pending Customer' },
    ],
    resolutionNotes: '',
    createdAt: minutesAgo(320),
    updatedAt: minutesAgo(295),
  },
  {
    id: 'INC-4103',
    subject: 'Salesforce API Rate Limit Exceeded During Nightly Data Warehouse Sync',
    description:
      'Snowflake → Salesforce sync job fails nightly with HTTP 429. Bulk API concurrency exceeded during the 02:00 UTC window shared with marketing sync.',
    status: 'open',
    priority: 'medium',
    category: 'Enterprise SaaS',
    requester: REQUESTER_FINANCE,
    assigneeId: null,
    assignedTeam: 'Business Apps',
    environment: 'Production',
    affectedAssetId: 'ETL-SNOWFLAKE-01',
    slaTargetMinutes: 480,
    slaRemainingMinutes: 320,
    tags: ['salesforce', 'etl', 'rate-limit'],
    subtasks: [],
    comments: [],
    auditLogs: [
      { id: 'al-12', timestamp: minutesAgo(160), actorName: 'Sarah Jenkins', actionSummary: 'Created ticket via Service Portal' },
    ],
    resolutionNotes: '',
    createdAt: minutesAgo(160),
    updatedAt: minutesAgo(160),
  },
];

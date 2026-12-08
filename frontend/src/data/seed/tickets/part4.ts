import type { EnterpriseTicket } from '../../../types/ticketing';

import { REQUESTER_FINANCE, REQUESTER_OPS } from '../agents';
import { minutesAgo } from '../time';

export const TICKETS_4: EnterpriseTicket[] = [
  {
    id: 'INC-4102',
    subject: 'Provision Read-Only Staging Database Replica for Q4 Audit Team',
    description:
      'Audit team needs a read-only replica of the staging Postgres cluster for Q4 sampling. Requested refresh cadence: weekly.',
    status: 'open',
    priority: 'low',
    category: 'Infrastructure & Cloud',
    requester: REQUESTER_FINANCE,
    assigneeId: null,
    assignedTeam: 'Platform SRE',
    environment: 'Staging',
    affectedAssetId: 'PG-STG-REPLICA-04',
    slaTargetMinutes: 480,
    slaRemainingMinutes: 260,
    tags: ['database', 'provisioning', 'audit'],
    subtasks: [
      { id: 'st-11', title: 'Snapshot base backup', completed: false, assigneeName: 'Platform SRE' },
      { id: 'st-12', title: 'Grant read-only role to audit group', completed: false, assigneeName: 'Platform SRE' },
    ],
    comments: [],
    auditLogs: [
      { id: 'al-13', timestamp: minutesAgo(220), actorName: 'Sarah Jenkins', actionSummary: 'Created ticket via Service Portal' },
    ],
    resolutionNotes: '',
    createdAt: minutesAgo(220),
    updatedAt: minutesAgo(220),
  },
  {
    id: 'INC-4101',
    subject: 'Core Switch Port Flapping in Building B Server Room',
    description:
      'Ports Gi1/0/12-14 on core switch SW-CORE-BLDGB-01 flapping every 40-90 seconds. VLAN 210 (voice) users dropping calls intermittently.',
    status: 'escalated',
    priority: 'high',
    category: 'Network & VPN',
    requester: REQUESTER_OPS,
    assigneeId: 'usr-priya',
    assignedTeam: 'Network Engineering',
    environment: 'Corporate HQ',
    affectedAssetId: 'SW-CORE-BLDGB-01',
    slaTargetMinutes: 90,
    slaRemainingMinutes: -15,
    tags: ['switching', 'flapping', 'sla-breach'],
    subtasks: [
      { id: 'st-13', title: 'Replace patch cable run to IDF-B2', completed: false, assigneeName: 'Priya Nair' },
      { id: 'st-14', title: 'Check for STP topology changes', completed: true, assigneeName: 'Priya Nair' },
    ],
    comments: [
      {
        id: 'cm-10',
        ticketId: 'INC-4101',
        authorId: 'usr-priya',
        authorName: 'Priya Nair',
        authorRole: 'Network Engineer',
        isInternalNote: true,
        body: 'STP TCN count spiking in sync with flaps. Likely physical layer. SLA already breached — notify service owner.',
        createdAt: minutesAgo(140),
      },
    ],
    auditLogs: [
      { id: 'al-14', timestamp: minutesAgo(180), actorName: 'Lena Fischer', actionSummary: 'Created ticket via Service Portal' },
      { id: 'al-15', timestamp: minutesAgo(150), actorName: 'Priya Nair', actionSummary: 'Status changed Open → Escalated' },
    ],
    resolutionNotes: '',
    createdAt: minutesAgo(180),
    updatedAt: minutesAgo(140),
  },
];

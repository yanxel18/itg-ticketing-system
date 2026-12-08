import type { EnterpriseTicket } from '../../../types/ticketing';

import { REQUESTER_HR, REQUESTER_OPS } from '../agents';
import { minutesAgo } from '../time';

export const TICKETS_5: EnterpriseTicket[] = [
  {
    id: 'INC-4100',
    subject: 'Automated Certificate Renewal Failed for Internal Wiki',
    description:
      'ACME-Let\'s-Encrypt style internal CA renewal job failed for wiki.acmecorp.internal. Cert expired at 00:00 UTC causing browser warnings.',
    status: 'resolved',
    priority: 'medium',
    category: 'Infrastructure & Cloud',
    requester: REQUESTER_OPS,
    assigneeId: 'usr-kenji',
    assignedTeam: 'Platform SRE',
    environment: 'Production',
    affectedAssetId: 'CERT-MGR-01',
    slaTargetMinutes: 120,
    slaRemainingMinutes: 45,
    tags: ['certificates', 'automation'],
    subtasks: [
      { id: 'st-15', title: 'Re-run renewal job with fixed DNS-01 hook', completed: true, assigneeName: 'Kenji Takahashi' },
      { id: 'st-16', title: 'Add expiry alerting at T-14 days', completed: true, assigneeName: 'Kenji Takahashi' },
    ],
    comments: [
      {
        id: 'cm-11',
        ticketId: 'INC-4100',
        authorId: 'usr-kenji',
        authorName: 'Kenji Takahashi',
        authorRole: 'Principal SRE',
        isInternalNote: false,
        body: 'Renewal job fixed and new certificate deployed. Wiki is serving valid certs again.',
        createdAt: minutesAgo(400),
      },
    ],
    auditLogs: [
      { id: 'al-16', timestamp: minutesAgo(520), actorName: 'Monitoring Bot', actionSummary: 'Auto-created ticket from cert expiry probe' },
      { id: 'al-17', timestamp: minutesAgo(390), actorName: 'Kenji Takahashi', actionSummary: 'Status changed In Progress → Resolved' },
    ],
    resolutionNotes:
      'Root cause: DNS-01 validation hook used a stale TXT record prefix after the DNS zone migration. Fixed the hook, re-issued the certificate, and added T-14 day expiry alerting to cert-manager.',
    createdAt: minutesAgo(520),
    updatedAt: minutesAgo(390),
  },
  {
    id: 'INC-4099',
    subject: 'New Hire Onboarding Laptop & YubiKey Hardware Kit — VP of Product',
    description:
      'Standard onboarding kit for incoming VP of Product: MacBook Pro 16", YubiKey 5C NFC, dock, and monitor. Start date next Monday.',
    status: 'closed',
    priority: 'low',
    category: 'Endpoint Hardware',
    requester: REQUESTER_HR,
    assigneeId: null,
    assignedTeam: 'Endpoint Services',
    environment: 'Corporate HQ',
    affectedAssetId: 'KIT-ONB-992',
    slaTargetMinutes: 1440,
    slaRemainingMinutes: 900,
    tags: ['onboarding', 'hardware'],
    subtasks: [
      { id: 'st-17', title: 'Image laptop with standard build', completed: true, assigneeName: 'Endpoint Services' },
      { id: 'st-18', title: 'Enroll YubiKey in FIDO inventory', completed: true, assigneeName: 'Endpoint Services' },
    ],
    comments: [
      {
        id: 'cm-12',
        ticketId: 'INC-4099',
        authorId: 'usr-tom',
        authorName: 'Tomas Silva',
        authorRole: 'Requester',
        isInternalNote: false,
        body: 'Kit delivered and imaged. Welcome packet ready at reception.',
        createdAt: minutesAgo(2000),
      },
    ],
    auditLogs: [
      { id: 'al-18', timestamp: minutesAgo(2880), actorName: 'Tomas Silva', actionSummary: 'Created ticket via Service Portal' },
      { id: 'al-19', timestamp: minutesAgo(1900), actorName: 'Endpoint Services', actionSummary: 'Status changed In Progress → Resolved' },
      { id: 'al-20', timestamp: minutesAgo(1800), actorName: 'Tomas Silva', actionSummary: 'Status changed Resolved → Closed' },
    ],
    resolutionNotes: 'Hardware kit assembled, imaged, and staged for pickup. Ticket closed after requester confirmation.',
    createdAt: minutesAgo(2880),
    updatedAt: minutesAgo(1800),
  },
];

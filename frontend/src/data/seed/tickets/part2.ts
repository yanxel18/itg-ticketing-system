import type { EnterpriseTicket } from '../../../types/ticketing';

import { REQUESTER_ENG, REQUESTER_HR } from '../agents';
import { minutesAgo } from '../time';

export const TICKETS_2: EnterpriseTicket[] = [
  {
    id: 'INC-4106',
    subject: 'Tokyo & Frankfurt Split-Tunnel VPN Packet Loss > 18%',
    description:
      'Remote staff in APAC and EMEA report 18-25% packet loss on split-tunnel VPN. Edge firewall FW-EDGE-TYO-02 shows rising CRC errors on uplink port Gi0/2.',
    status: 'open',
    priority: 'high',
    category: 'Network & VPN',
    requester: REQUESTER_ENG,
    assigneeId: 'usr-priya',
    assignedTeam: 'Network Engineering',
    environment: 'Remote',
    affectedAssetId: 'FW-EDGE-TYO-02',
    slaTargetMinutes: 90,
    slaRemainingMinutes: 55,
    tags: ['vpn', 'packet-loss', 'apac'],
    subtasks: [
      { id: 'st-6', title: 'Swap SFP+ module on Gi0/2', completed: false, assigneeName: 'Priya Nair' },
    ],
    comments: [
      {
        id: 'cm-6',
        ticketId: 'INC-4106',
        authorId: 'usr-priya',
        authorName: 'Priya Nair',
        authorRole: 'Network Engineer',
        isInternalNote: false,
        body: 'We suspect a degraded optic on the Tokyo edge uplink. Field engineer dispatched; ETA 2 hours.',
        createdAt: minutesAgo(40),
      },
    ],
    auditLogs: [
      { id: 'al-6', timestamp: minutesAgo(48), actorName: 'Daniel Okafor', actionSummary: 'Created ticket via Service Portal' },
      { id: 'al-7', timestamp: minutesAgo(42), actorName: 'Priya Nair', actionSummary: 'Assigned to Network Engineering' },
    ],
    resolutionNotes: '',
    createdAt: minutesAgo(48),
    updatedAt: minutesAgo(40),
  },
  {
    id: 'INC-4105',
    subject: 'Suspicious PowerShell Execution Alert on HR Workstation',
    description:
      'EDR flagged encoded PowerShell (base64 -enc) spawning from WINWORD.EXE on WKS-HR-8841. Host isolated automatically. Possible phishing payload.',
    status: 'in_progress',
    priority: 'high',
    category: 'Security Incident',
    requester: REQUESTER_HR,
    assigneeId: 'usr-marcus',
    assignedTeam: 'SOC Tier 3',
    environment: 'Corporate HQ',
    affectedAssetId: 'WKS-HR-8841',
    slaTargetMinutes: 30,
    slaRemainingMinutes: 95,
    tags: ['edr', 'phishing', 'isolation'],
    subtasks: [
      { id: 'st-7', title: 'Pull memory image for forensics', completed: true, assigneeName: 'Marcus Vance' },
      { id: 'st-8', title: 'Hash-check dropped binary against threat intel', completed: false, assigneeName: 'Marcus Vance' },
      { id: 'st-9', title: 'Reset user credentials', completed: false, assigneeName: 'Elena Rostova' },
    ],
    comments: [
      {
        id: 'cm-7',
        ticketId: 'INC-4105',
        authorId: 'usr-marcus',
        authorName: 'Marcus Vance',
        authorRole: 'SOC Tier 3',
        isInternalNote: true,
        body: 'IOC match on dropped DLL — known AgentTesla variant. Expanding hunt to all HR OU endpoints. Do not re-image until forensics complete.',
        createdAt: minutesAgo(120),
      },
      {
        id: 'cm-8',
        ticketId: 'INC-4105',
        authorId: 'usr-marcus',
        authorName: 'Marcus Vance',
        authorRole: 'SOC Tier 3',
        isInternalNote: false,
        body: 'Your workstation has been isolated as a precaution while we investigate. No data exfiltration observed so far.',
        createdAt: minutesAgo(110),
      },
    ],
    auditLogs: [
      { id: 'al-8', timestamp: minutesAgo(135), actorName: 'EDR Automation', actionSummary: 'Auto-created ticket, host isolated' },
      { id: 'al-9', timestamp: minutesAgo(125), actorName: 'Marcus Vance', actionSummary: 'Status changed Open → In Progress' },
    ],
    resolutionNotes: '',
    createdAt: minutesAgo(135),
    updatedAt: minutesAgo(110),
  },
];

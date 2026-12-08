import type { ResponseMacro } from '../../types/ticketing';

export const SEED_MACROS: ResponseMacro[] = [
  {
    id: 'mac-vpn-reset',
    title: 'VPN Session Reset Guidance',
    shortcut: '/vpn-reset',
    bodyTemplate:
      'Hi {{requester.name}},\n\nWe have reset your VPN session state on the edge concentrator. Please reconnect your client and confirm connectivity.\n\nIf packet loss persists, capture a traceroute to the nearest gateway and attach it here.\n\n— {{agent.name}}, {{agent.team}}',
  },
  {
    id: 'mac-escalation',
    title: 'Escalation to War Room',
    shortcut: '/escalate',
    targetStatus: 'escalated',
    bodyTemplate:
      'Escalating {{ticket.id}} to the incident war room. Bridge: +1-555-0142, conf 8821.\n\nSeverity confirmed as {{ticket.priority}}. SRE lead is paging the on-call principal.\n\nNext update within 15 minutes.',
  },
  {
    id: 'mac-info-request',
    title: 'Request More Information',
    shortcut: '/need-info',
    targetStatus: 'pending_customer',
    bodyTemplate:
      'Hi {{requester.name}},\n\nTo continue troubleshooting {{ticket.id}} we need:\n1. Exact time the issue started\n2. Screenshot or error output\n3. Whether the issue is reproducible right now\n\nMarking this Pending Customer until we hear back.',
  },
  {
    id: 'mac-resolution',
    title: 'Resolution Summary',
    shortcut: '/resolve',
    targetStatus: 'resolved',
    bodyTemplate:
      'Hi {{requester.name}},\n\n{{ticket.id}} has been resolved. Root cause: configuration drift on {{ticket.asset}}. Fix applied and verified in {{ticket.environment}}.\n\nPlease reopen within 5 business days if symptoms return.\n\n— {{agent.name}}',
  },
];

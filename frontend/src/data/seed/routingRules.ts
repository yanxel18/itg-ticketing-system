import type { RoutingRule } from '../../types/ticketing';

export const SEED_ROUTING_RULES: RoutingRule[] = [
  { id: 'rr-1', category: 'Infrastructure & Cloud', team: 'Platform SRE', assigneeId: 'usr-kenji', slaTargetMinutes: 60 },
  { id: 'rr-2', category: 'Identity & IAM', team: 'IAM Operations', assigneeId: 'usr-elena', slaTargetMinutes: 45 },
  { id: 'rr-3', category: 'Network & VPN', team: 'Network Engineering', assigneeId: 'usr-priya', slaTargetMinutes: 90 },
  { id: 'rr-4', category: 'Security Incident', team: 'SOC Tier 3', assigneeId: 'usr-marcus', slaTargetMinutes: 30 },
  { id: 'rr-5', category: 'Endpoint Hardware', team: 'Endpoint Services', assigneeId: null, slaTargetMinutes: 240 },
  { id: 'rr-6', category: 'Enterprise SaaS', team: 'Business Apps', assigneeId: null, slaTargetMinutes: 480 },
];

import { describe, it, expect } from 'vitest';
import {
  buildQueueFilterOptions,
  UNASSIGNED_FILTER,
} from '../../src/store/filterOptions';
import {
  CATEGORIES,
  ENVIRONMENTS,
  PRIORITIES,
  USER_BASES,
} from '../../src/types/ticketing';
import type {
  EnterpriseTicket,
  RoutingRule,
  UserProfile,
} from '../../src/types/ticketing';

const makeTicket = (
  over: Partial<EnterpriseTicket> = {},
  requesterOver: Partial<UserProfile> = {},
): EnterpriseTicket => ({
  id: 'INC-1',
  subject: 's',
  description: 'd',
  status: 'open',
  priority: 'medium',
  category: 'Enterprise SaaS',
  requester: {
    id: 'u1',
    name: 'Requester',
    email: 'r@acmecorp.example',
    role: 'requester',
    department: 'IT Operations',
    avatarInitials: 'RQ',
    onlineStatus: 'offline',
    ...requesterOver,
  },
  assigneeId: null,
  assignedTeam: 'Unassigned',
  environment: 'Production',
  affectedAssetId: 'UNASSIGNED',
  slaTargetMinutes: 60,
  slaRemainingMinutes: 30,
  tags: [],
  subtasks: [],
  comments: [],
  auditLogs: [],
  resolutionNotes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

const makeAgent = (id: string): UserProfile => ({
  id,
  name: `Agent ${id}`,
  email: `${id}@acmecorp.example`,
  role: 'agent',
  department: 'IT Operations',
  avatarInitials: id.slice(0, 2).toUpperCase(),
  onlineStatus: 'online',
});

const emptyOptions = buildQueueFilterOptions([], [], []);

describe('buildQueueFilterOptions', () => {
  it('starts enumerated lists from the canonical constants', () => {
    expect(emptyOptions.priorities).toEqual([...PRIORITIES]);
    expect(emptyOptions.categories).toEqual([...CATEGORIES]);
    expect(emptyOptions.environments).toEqual([...ENVIRONMENTS]);
    expect(emptyOptions.bases).toEqual([...USER_BASES]);
    expect(emptyOptions.departments).toEqual([]);
    expect(emptyOptions.teams).toEqual([]);
    expect(emptyOptions.assignees).toEqual([UNASSIGNED_FILTER]);
  });

  it('appends legacy live values instead of hiding them', () => {
    const legacy = makeTicket({
      priority: 'URGENT' as EnterpriseTicket['priority'],
      category: 'Legacy Category' as EnterpriseTicket['category'],
      environment: 'Legacy Env' as EnterpriseTicket['environment'],
    });
    const options = buildQueueFilterOptions([legacy], [], []);
    expect(options.priorities).toEqual([...PRIORITIES, 'URGENT']);
    expect(options.categories).toEqual([...CATEGORIES, 'Legacy Category']);
    expect(options.environments).toEqual([...ENVIRONMENTS, 'Legacy Env']);
  });

  it('collects distinct departments and teams in first-seen order', () => {
    const tickets = [
      makeTicket({ assignedTeam: 'Desk Side' }, { department: 'Facilities' }),
      makeTicket({ assignedTeam: 'Desk Side' }, { department: 'IT Operations' }),
      makeTicket({ assignedTeam: 'Field Ops' }, { department: 'Facilities' }),
    ];
    const rules: RoutingRule[] = [
      { id: 'r1', category: 'Network & VPN', team: 'Network', assigneeId: null, slaTargetMinutes: 60 },
      { id: 'r2', category: 'Identity & IAM', team: 'Desk Side', assigneeId: null, slaTargetMinutes: 60 },
    ];
    const options = buildQueueFilterOptions(tickets, [], rules);
    expect(options.departments).toEqual(['Facilities', 'IT Operations']);
    expect(options.teams).toEqual(['Network', 'Desk Side', 'Field Ops']);
  });

  it('leads assignee options with the unassigned sentinel, then agent ids', () => {
    const options = buildQueueFilterOptions([makeTicket()], [makeAgent('a2'), makeAgent('a1')], []);
    expect(options.assignees).toEqual([UNASSIGNED_FILTER, 'a2', 'a1']);
  });

  it('appends live requester bases seen on tickets', () => {
    // CCTY is canonical; only a base outside USER_BASES exercises the append.
    const tickets = [
      makeTicket({}, { base: 'ZZTY' }),
      makeTicket({}, { base: 'ZZTY' }),
      makeTicket({}, { base: null }),
    ];
    const options = buildQueueFilterOptions(tickets, [], []);
    expect(options.bases).toEqual([...USER_BASES, 'ZZTY']);
  });
});

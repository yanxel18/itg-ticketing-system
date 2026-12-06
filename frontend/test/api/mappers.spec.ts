import { describe, it, expect } from 'vitest';
import {
  mapUser,
  mapTicket,
  mapMacro,
  mapRoutingRule,
  toGqlStatus,
  toGqlPriority,
  toGqlCategory,
  toGqlEnvironment,
  type GqlTicket,
} from '../../src/api/mappers';

describe('enum reverse mappers', () => {
  it('maps statuses to GraphQL enums', () => {
    expect(toGqlStatus('open')).toBe('OPEN');
    expect(toGqlStatus('in_progress')).toBe('IN_PROGRESS');
    expect(toGqlStatus('pending_customer')).toBe('PENDING_CUSTOMER');
    expect(toGqlStatus('escalated')).toBe('ESCALATED');
    expect(toGqlStatus('resolved')).toBe('RESOLVED');
    expect(toGqlStatus('closed')).toBe('CLOSED');
  });

  it('maps priorities to GraphQL enums', () => {
    expect(toGqlPriority('critical')).toBe('CRITICAL');
    expect(toGqlPriority('low')).toBe('LOW');
  });

  it('maps categories to GraphQL enums', () => {
    expect(toGqlCategory('Infrastructure & Cloud')).toBe('INFRASTRUCTURE_CLOUD');
    expect(toGqlCategory('Security Incident')).toBe('SECURITY_INCIDENT');
  });

  it('maps environments to GraphQL enums', () => {
    expect(toGqlEnvironment('Corporate HQ')).toBe('CORPORATE_HQ');
    expect(toGqlEnvironment('Remote')).toBe('REMOTE');
  });
});

describe('mapUser', () => {
  it('maps a GraphQL user to a profile', () => {
    const u = mapUser({
      id: 'u1',
      name: 'Kenji Takahashi',
      email: 'k@x.com',
      role: 'AGENT',
      title: 'SRE',
    });
    expect(u.id).toBe('u1');
    expect(u.role).toBe('agent');
    expect(u.department).toBe('SRE');
    expect(u.avatarInitials).toBe('KT');
    expect(u.onlineStatus).toBe('online');
  });

  it('falls back for null users', () => {
    const u = mapUser(null);
    expect(u.id).toBe('unknown');
    expect(u.name).toBe('Unassigned');
    expect(u.avatarInitials).toBe('??');
  });

  it('handles unknown roles and missing title', () => {
    const u = mapUser({ id: 'u2', name: 'X', email: '', role: 'GUEST' });
    expect(u.role).toBe('requester');
    expect(u.department).toBe('Unspecified');
  });
});

const gqlTicket: GqlTicket = {
  id: 'srv-1',
  ticketNumber: 'INC-4101',
  subject: 'S',
  description: 'D',
  status: 'IN_PROGRESS',
  priority: 'CRITICAL',
  category: 'NETWORK_VPN',
  environment: 'CORPORATE_HQ',
  assignedTeam: 'NET',
  asset: 'ASSET-1',
  slaTargetMinutes: 60,
  slaRemainingMinutes: 20,
  resolutionNotes: null,
  tags: ['net', 'p1'],
  requester: { id: 'r1', name: 'Req User', email: 'r@x.com', role: 'REQUESTER' },
  assignee: { id: 'a1', name: 'Agent One', email: 'a@x.com', role: 'AGENT' },
  comments: [
    {
      id: 'c1',
      body: 'hi',
      visibility: 'INTERNAL',
      edited: true,
      author: { id: 'a1', name: 'Agent One', email: 'a@x.com', role: 'AGENT' },
      createdAt: '2026-01-01T00:00:00Z',
    },
  ],
  subtasks: [
    {
      id: 's1',
      title: 'task',
      completed: false,
      assignee: null,
      createdAt: '2026-01-01T00:00:00Z',
    },
  ],
  auditLogs: [
    {
      id: 'al1',
      action: 'Created',
      actor: { id: 'r1', name: 'Req User', email: 'r@x.com', role: 'REQUESTER' },
      createdAt: '2026-01-01T00:00:00Z',
    },
  ],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-02T00:00:00Z',
};

describe('mapTicket', () => {
  it('maps a full GraphQL ticket', () => {
    const t = mapTicket(gqlTicket);
    expect(t.id).toBe('INC-4101');
    expect(t.status).toBe('in_progress');
    expect(t.priority).toBe('critical');
    expect(t.category).toBe('Network & VPN');
    expect(t.environment).toBe('Corporate HQ');
    expect(t.assigneeId).toBe('a1');
    expect(t.comments[0].isInternalNote).toBe(true);
    expect(t.comments[0].editedAt).toBeDefined();
    expect(t.subtasks[0].assigneeName).toBe('Unassigned');
    expect(t.auditLogs[0].actorName).toBe('Req User');
    expect(t.resolutionNotes).toBe('');
  });

  it('handles missing assignee and unknown enums', () => {
    const t = mapTicket({
      ...gqlTicket,
      assignee: null,
      status: 'SOMETHING_NEW',
      priority: 'UNKNOWN',
      category: 'UNKNOWN',
      environment: 'UNKNOWN',
      tags: null as never,
      comments: null as never,
      subtasks: null as never,
      auditLogs: null as never,
    });
    expect(t.assigneeId).toBeNull();
    expect(t.status).toBe('open');
    expect(t.priority).toBe('medium');
    expect(t.tags).toEqual([]);
    expect(t.comments).toEqual([]);
  });

  it('falls back to id when ticketNumber is empty', () => {
    const t = mapTicket({ ...gqlTicket, ticketNumber: '' });
    expect(t.id).toBe('srv-1');
  });

  it('maps comment without edited flag and missing author fields', () => {
    const t = mapTicket({
      ...gqlTicket,
      comments: [
        {
          id: 'c2',
          body: 'plain',
          visibility: 'PUBLIC',
          edited: false,
          author: { id: 'r1', name: 'R', email: '', role: 'REQUESTER' },
          createdAt: '2026-01-01T00:00:00Z',
        },
      ],
    });
    expect(t.comments[0].editedAt).toBeUndefined();
    expect(t.comments[0].isInternalNote).toBe(false);
  });

  it('handles missing resolution notes and assignee team', () => {
    const t = mapTicket({
      ...gqlTicket,
      resolutionNotes: 'Fixed it',
      assignedTeam: null,
      asset: null,
    });
    expect(t.resolutionNotes).toBe('Fixed it');
    expect(t.assignedTeam).toBe('Unassigned');
    expect(t.affectedAssetId).toBe('UNASSIGNED');
  });
});

describe('mapMacro / mapRoutingRule', () => {
  it('maps macros', () => {
    const m = mapMacro({ id: 'm1', name: 'Greet', shortcut: '/g', body: 'Hi' });
    expect(m.title).toBe('Greet');
    expect(m.bodyTemplate).toBe('Hi');
  });

  it('maps routing rules', () => {
    const r = mapRoutingRule({
      id: 'rr1',
      category: 'IDENTITY_IAM',
      team: 'IAM',
      assigneeId: null,
      slaMinutes: 90,
    });
    expect(r.category).toBe('Identity & IAM');
    expect(r.slaTargetMinutes).toBe(90);
    expect(r.assigneeId).toBeNull();
  });

  it('handles unknown routing category', () => {
    const r = mapRoutingRule({
      id: 'rr2',
      category: 'MYSTERY',
      team: 'T',
      slaMinutes: 10,
    });
    expect(r.category).toBe('Enterprise SaaS');
  });
});
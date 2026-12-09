import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  SearchIndexerService,
  SearchIndexerResolver,
} from '../../src/search/search-indexer.service';
import { createPrismaMock } from '../helpers';

/**
 * The indexer turns Postgres rows into Elasticsearch documents. These tests
 * cover that mapping plus the on-write/reindex hooks, with SearchService
 * stubbed so no live Elasticsearch is needed.
 */
describe('SearchIndexerService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let search: {
    indexDoc: ReturnType<typeof vi.fn>;
    unindex: ReturnType<typeof vi.fn>;
    reindexAll: ReturnType<typeof vi.fn>;
  };
  let service: SearchIndexerService;

  const ticketRow = (over: Record<string, any> = {}) => ({
    id: 't1',
    ticketNumber: 'INC-1',
    subject: 'VPN down',
    description: 'cannot connect',
    resolutionNotes: null,
    status: 'OPEN',
    priority: 'HIGH',
    category: 'NETWORK_VPN',
    tags: ['vpn', 'remote'],
    assignedTeam: 'Platform SRE',
    createdAt: new Date('2026-12-01T10:00:00Z'),
    requester: { name: 'Lena Fischer' },
    assignee: { name: 'Kenji Sato' },
    ...over,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    search = {
      indexDoc: vi.fn().mockResolvedValue(undefined),
      unindex: vi.fn().mockResolvedValue(undefined),
      reindexAll: vi.fn().mockResolvedValue(7),
    };
    service = new SearchIndexerService(prisma as any, search as any);
  });

  it('maps a ticket row into a search document', async () => {
    prisma.ticket.findMany.mockResolvedValue([ticketRow()]);

    const docs = await service.loadTickets();
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({
      id: 't1',
      type: 'ticket',
      title: 'VPN down',
      tags: ['vpn', 'remote'],
      ref: 'INC-1',
      status: 'OPEN',
      priority: 'HIGH',
      category: 'NETWORK_VPN',
      requesterName: 'Lena Fischer',
      assigneeName: 'Kenji Sato',
      team: 'Platform SRE',
    });
    // Body combines description and resolution notes.
    expect(docs[0].body).toBe('cannot connect\n');
  });

  it('includes resolution notes in the ticket body when present', async () => {
    prisma.ticket.findMany.mockResolvedValue([
      ticketRow({ description: 'symptom', resolutionNotes: 'replaced cert' }),
    ]);

    const docs = await service.loadTickets();
    expect(docs[0].body).toBe('symptom\nreplaced cert');
  });

  it('tolerates a ticket with no description or notes', async () => {
    prisma.ticket.findMany.mockResolvedValue([
      ticketRow({ description: null, resolutionNotes: null, tags: [] }),
    ]);

    const docs = await service.loadTickets();
    expect(docs[0].body).toBe('\n');
  });

  it('maps users into documents, falling back to email for ref', async () => {
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'u1',
        name: 'Kenji Sato',
        email: 'kenji@acmecorp.com',
        title: 'SRE',
        username: 'jt0191340',
        base: 'JTY',
        role: 'AGENT',
        createdAt: new Date('2026-11-01T00:00:00Z'),
      },
      {
        id: 'u2',
        name: 'No Username',
        email: 'nobody@acmecorp.com',
        title: null,
        username: null,
        base: 'CGTY',
        role: 'REQUESTER',
        createdAt: new Date('2026-11-02T00:00:00Z'),
      },
    ]);

    const docs = await service.loadUsers();
    expect(docs[0]).toMatchObject({
      type: 'user',
      title: 'Kenji Sato (kenji@acmecorp.com)',
      body: 'SRE jt0191340 JTY',
      tags: ['AGENT'],
      ref: 'jt0191340',
    });
    // Missing username falls back to the email address.
    expect(docs[1].ref).toBe('nobody@acmecorp.com');
  });

  it('maps macros into documents', async () => {
    prisma.macro.findMany.mockResolvedValue([
      {
        id: 'm1',
        name: 'Resolve',
        shortcut: '/resolve',
        body: 'Fixed.',
        createdAt: new Date('2026-11-03T00:00:00Z'),
      },
    ]);

    const docs = await service.loadMacros();
    expect(docs[0]).toMatchObject({ type: 'macro', title: 'Resolve', body: 'Fixed.', ref: '/resolve' });
  });

  it('maps audit logs and degrades when ticket/actor are missing', async () => {
    prisma.auditLog.findMany.mockResolvedValue([
      {
        id: 'a1',
        action: 'Status changed Open → Resolved',
        ticketId: 't1',
        createdAt: new Date('2026-11-04T00:00:00Z'),
        ticket: { subject: 'VPN down', ticketNumber: 'INC-1' },
        actor: { name: 'Kenji Sato' },
      },
      {
        id: 'a2',
        action: 'Orphan entry',
        ticketId: 'gone',
        createdAt: new Date('2026-11-05T00:00:00Z'),
        ticket: null,
        actor: null,
      },
    ]);

    const docs = await service.loadAudit();
    expect(docs[0]).toMatchObject({
      type: 'audit',
      title: 'Status changed Open → Resolved',
      body: 'VPN down by Kenji Sato',
      ref: 'INC-1',
    });
    // Missing relations degrade instead of throwing.
    expect(docs[1]).toMatchObject({ body: ' by unknown', ref: '' });
  });

  it('indexes a single ticket from its current row', async () => {
    prisma.ticket.findUnique.mockResolvedValue(ticketRow());

    await service.indexTicket('t1');
    expect(search.indexDoc).toHaveBeenCalledTimes(1);
    expect(search.indexDoc.mock.calls[0][0]).toMatchObject({ id: 't1', type: 'ticket', title: 'VPN down' });
  });

  it('removes the document when the ticket no longer exists', async () => {
    prisma.ticket.findUnique.mockResolvedValue(null);

    await service.indexTicket('deleted');
    expect(search.indexDoc).not.toHaveBeenCalled();
    expect(search.unindex).toHaveBeenCalledWith('ticket', 'deleted');
  });

  it('reindexes every collection in order', async () => {
    search.reindexAll.mockImplementation(async (loaders: (() => Promise<unknown>)[]) => {
      await Promise.all(loaders.map((l) => l()));
      return 42;
    });
    prisma.ticket.findMany.mockResolvedValue([ticketRow()]);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.routingRule.findMany.mockResolvedValue([]);
    prisma.macro.findMany.mockResolvedValue([]);
    prisma.referenceValue.findMany.mockResolvedValue([]);
    prisma.auditLog.findMany.mockResolvedValue([]);

    await expect(service.reindexAll()).resolves.toBe(42);
    expect(search.reindexAll).toHaveBeenCalledTimes(1);
    expect(prisma.ticket.findMany).toHaveBeenCalled();
    expect(prisma.user.findMany).toHaveBeenCalled();
    expect(prisma.routingRule.findMany).toHaveBeenCalled();
    expect(prisma.macro.findMany).toHaveBeenCalled();
    expect(prisma.referenceValue.findMany).toHaveBeenCalled();
    expect(prisma.auditLog.findMany).toHaveBeenCalled();
  });

  it('maps teams by aggregating ticket assignments and routing rules', async () => {
    prisma.ticket.findMany.mockResolvedValue([
      { assignedTeam: 'Platform SRE' },
      { assignedTeam: 'Platform SRE' },
      { assignedTeam: null },
      { assignedTeam: 'Network Ops' },
      { assignedTeam: 'Walk-in Desk' },
    ]);
    prisma.routingRule.findMany.mockResolvedValue([
      { team: 'Platform SRE', category: 'INFRASTRUCTURE_CLOUD' },
      { team: 'Network Ops', category: 'NETWORK_VPN' },
      { team: '', category: 'SECURITY_INCIDENT' },
      { team: 'Service Desk', category: 'ENDPOINT_HARDWARE' },
    ]);

    const docs = await service.loadTeams();
    // Duplicates collapse, nulls drop, rule-only teams appear, insertion order holds.
    expect(docs.map((d) => d.id)).toEqual([
      'Platform SRE',
      'Network Ops',
      'Walk-in Desk',
      'Service Desk',
    ]);
    expect(docs[0]).toMatchObject({
      type: 'team',
      title: 'Platform SRE',
      ref: 'Platform SRE',
      body: 'Service team — handles INFRASTRUCTURE_CLOUD',
      tags: ['team'],
    });
    // A team known only from ticket assignments still gets a doc.
    expect(docs.find((d) => d.id === 'Walk-in Desk')?.body).toBe('Service team');
  });

  it('maps routing rules with assignee and SLA details', async () => {
    prisma.routingRule.findMany.mockResolvedValue([
      {
        id: 'r1',
        category: 'NETWORK_VPN',
        team: 'Network Ops',
        slaMinutes: 45,
        assignee: { name: 'Kenji Sato' },
      },
      {
        id: 'r2',
        category: 'IDENTITY_IAM',
        team: 'Platform SRE',
        slaMinutes: 60,
        assignee: null,
      },
    ]);

    const docs = await service.loadRoutingRules();
    expect(docs[0]).toMatchObject({
      id: 'r1',
      type: 'routing',
      title: 'Routing — NETWORK_VPN',
      body: 'Team Network Ops · assignee Kenji Sato · SLA 45 min',
      ref: 'NETWORK_VPN',
      tags: ['NETWORK_VPN'],
    });
    expect(docs[1].body).toBe('Team Platform SRE · SLA 60 min');
  });

  it('maps active reference values and falls back to the key for empty labels', async () => {
    prisma.referenceValue.findMany.mockResolvedValue([
      {
        id: 'v1',
        kind: 'TICKET_STATUS',
        key: 'OPEN',
        label: 'Open',
        createdAt: new Date('2026-11-06T00:00:00Z'),
      },
      {
        id: 'v2',
        kind: 'CATEGORY',
        key: 'NEW_STATUS',
        label: '',
        createdAt: new Date('2026-11-07T00:00:00Z'),
      },
    ]);

    const docs = await service.loadReferenceValues();
    expect(docs[0]).toMatchObject({
      id: 'v1',
      type: 'reference',
      title: 'TICKET_STATUS — Open',
      body: 'Reference value · kind TICKET_STATUS · key OPEN',
      ref: 'TICKET_STATUS:OPEN',
    });
    expect(docs[1].title).toBe('CATEGORY — NEW_STATUS');
    // Archived values must not be searchable.
    expect(prisma.referenceValue.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { active: true } }),
    );
  });
});

describe('SearchIndexerResolver', () => {
  it('delegates reindexSearch to the indexer', async () => {
    const indexer = { reindexAll: vi.fn().mockResolvedValue(11) };
    const resolver = new SearchIndexerResolver(indexer as any);
    await expect(resolver.reindexSearch()).resolves.toBe(11);
  });
});
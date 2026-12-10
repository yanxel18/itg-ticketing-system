import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { TicketsService } from '../../src/tickets/tickets.service';
import { PERMISSIONS } from '../../src/permissions/permission-keys';
import { REALTIME_EVENTS } from '../../src/realtime/event-bus';
import { createPrismaMock } from '../helpers';

describe('TicketsService', () => {
  const prisma = createPrismaMock();
  const permissions = {
    hasPermission: vi.fn(),
  };
  const notifications = {
    notify: vi.fn().mockResolvedValue(undefined),
  };
  const searchIndexer = {
    indexTicket: vi.fn().mockResolvedValue(undefined),
    search: { unindex: vi.fn().mockResolvedValue(undefined) },
  };
  const analytics = {
    invalidate: vi.fn(),
  };
  const eventBus = {
    publish: vi.fn(),
  };
  let service: TicketsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new TicketsService(
      prisma as any,
      permissions as any,
      notifications as any,
      searchIndexer as any,
      analytics as any,
      eventBus as any,
    );
  });

  describe('findAll', () => {
    it('agents see all tickets', async () => {
      permissions.hasPermission.mockResolvedValue(true);
      prisma.ticket.findMany.mockResolvedValue([]);
      await service.findAll({}, 'agent-1');
      const where = prisma.ticket.findMany.mock.calls[0][0].where;
      expect(where.requesterId).toBeUndefined();
    });

    it('requesters are scoped to tickets filed by or assigned to them', async () => {
      permissions.hasPermission.mockResolvedValue(false);
      prisma.ticket.findMany.mockResolvedValue([]);
      await service.findAll({}, 'req-1');
      const where = prisma.ticket.findMany.mock.calls[0][0].where;
      // V5-15: "related to my account" = filed OR assigned, AND-wrapped so a
      // search OR (buildWhere) cannot collide with the scope.
      expect(where.requesterId).toBeUndefined();
      expect(where.AND).toEqual([{ OR: [{ requesterId: 'req-1' }, { assigneeId: 'req-1' }] }]);
    });

    it('requester scope composes with the search filter instead of replacing it', async () => {
      permissions.hasPermission.mockResolvedValue(false);
      prisma.ticket.findMany.mockResolvedValue([]);
      await service.findAll({ search: 'printer' }, 'req-1');
      const where = prisma.ticket.findMany.mock.calls[0][0].where;
      expect(where.OR).toHaveLength(3); // buildWhere's search clauses
      expect(where.AND).toHaveLength(1); // plus the access scope
    });

    it('hides internal comments from callers without comment.readInternal', async () => {
      permissions.hasPermission.mockImplementation(
        async (_userId: string, key: string) => key === PERMISSIONS.TICKET_ASSIGN,
      );
      prisma.ticket.findMany.mockResolvedValue([]);
      await service.findAll({}, 'req-1');
      const include = prisma.ticket.findMany.mock.calls[0][0].include;
      expect(include.comments.where).toEqual({ visibility: 'PUBLIC' });
    });

    it('ships internal comments to callers with comment.readInternal', async () => {
      permissions.hasPermission.mockImplementation(
        async (_userId: string, key: string) =>
          key === PERMISSIONS.TICKET_ASSIGN ||
          key === PERMISSIONS.COMMENT_READ_INTERNAL,
      );
      prisma.ticket.findMany.mockResolvedValue([]);
      await service.findAll({}, 'agent-1');
      const include = prisma.ticket.findMany.mock.calls[0][0].include;
      expect(include.comments.where).toBeUndefined();
    });

    it('builds filters for status, search and tag', async () => {
      permissions.hasPermission.mockResolvedValue(true);
      prisma.ticket.findMany.mockResolvedValue([]);
      await service.findAll(
        { status: 'OPEN', search: 'printer', tag: 'urgent' },
        'agent-1',
      );
      const where = prisma.ticket.findMany.mock.calls[0][0].where;
      expect(where.status).toBe('OPEN');
      expect(where.tags).toEqual({ has: 'urgent' });
      expect(where.OR).toHaveLength(3);
    });
  });

  describe('findOne', () => {
    it('throws NotFound for missing ticket', async () => {
      prisma.ticket.findUnique.mockResolvedValue(null);
      await expect(service.findOne('t1', 'u1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws Forbidden when requester views another ticket', async () => {
      prisma.ticket.findUnique.mockResolvedValue({
        id: 't1',
        requesterId: 'other',
      });
      permissions.hasPermission.mockResolvedValue(false);
      await expect(service.findOne('t1', 'u1')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('returns ticket for owner', async () => {
      const ticket = { id: 't1', requesterId: 'u1' };
      prisma.ticket.findUnique.mockResolvedValue(ticket);
      permissions.hasPermission.mockResolvedValue(false);
      await expect(service.findOne('t1', 'u1')).resolves.toBe(ticket);
    });

    it('returns ticket when the requester is the assignee', async () => {
      // V5-15: the read scope is filed OR assigned, so findOne must honour
      // the assigned half too — otherwise a card in the requester's scoped
      // kanban would 403 when opened.
      const ticket = { id: 't1', requesterId: 'other', assigneeId: 'u1' };
      prisma.ticket.findUnique.mockResolvedValue(ticket);
      permissions.hasPermission.mockResolvedValue(false);
      await expect(service.findOne('t1', 'u1')).resolves.toBe(ticket);
    });

    it('returns any ticket for agents', async () => {
      const ticket = { id: 't1', requesterId: 'other' };
      prisma.ticket.findUnique.mockResolvedValue(ticket);
      permissions.hasPermission.mockResolvedValue(true);
      await expect(service.findOne('t1', 'agent-1')).resolves.toBe(ticket);
    });
  });

  describe('create', () => {
    it('applies routing rule defaults and logs audit', async () => {
      prisma.routingRule.findUnique.mockResolvedValue({
        team: 'NETWORK',
        assigneeId: 'agent-9',
        slaMinutes: 30,
      });
      prisma.ticket.count.mockResolvedValue(5);
      prisma.ticket.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 't1', ...data }),
      );
      prisma.auditLog.create.mockResolvedValue({});
      const ticket = await service.create(
        { subject: 'S', description: 'D', category: 'NETWORK' },
        'req-1',
      );
      expect(ticket.ticketNumber).toBe('INC-4114');
      expect(ticket.assignedTeam).toBe('NETWORK');
      expect(ticket.assigneeId).toBe('agent-9');
      expect(ticket.slaTargetMinutes).toBe(30);
      expect(prisma.auditLog.create).toHaveBeenCalledOnce();
    });

    it('falls back to defaults without routing rule', async () => {
      prisma.routingRule.findUnique.mockResolvedValue(null);
      prisma.ticket.count.mockResolvedValue(0);
      prisma.ticket.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 't2', ...data }),
      );
      prisma.auditLog.create.mockResolvedValue({});
      const ticket = await service.create(
        { subject: 'S', description: 'D', category: 'HARDWARE' },
        'req-1',
      );
      expect(ticket.environment).toBe('PRODUCTION');
      expect(ticket.priority).toBe('MEDIUM');
      expect(ticket.slaTargetMinutes).toBe(60);
    });
  });

  describe('update', () => {
    it('throws NotFound for missing ticket', async () => {
      prisma.ticket.findUnique.mockResolvedValue(null);
      await expect(service.update('t1', {}, 'u1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('logs status/priority/assignee changes', async () => {
      prisma.ticket.findUnique.mockResolvedValue({
        id: 't1',
        status: 'OPEN',
        priority: 'LOW',
        assigneeId: null,
      });
      prisma.ticket.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 't1', ...data }),
      );
      prisma.auditLog.create.mockResolvedValue({});
      await service.update(
        't1',
        { status: 'IN_PROGRESS', priority: 'HIGH', assigneeId: 'a1' },
        'agent-1',
      );
      expect(prisma.auditLog.create).toHaveBeenCalledOnce();
      const action = prisma.auditLog.create.mock.calls[0][0].data.action;
      expect(action).toContain('Status changed');
      expect(action).toContain('Priority set to HIGH');
    });

    it('does not log when nothing changed', async () => {
      prisma.ticket.findUnique.mockResolvedValue({
        id: 't1',
        status: 'OPEN',
        priority: 'LOW',
        assigneeId: null,
      });
      prisma.ticket.update.mockResolvedValue({ id: 't1' });
      await service.update('t1', { status: 'OPEN' }, 'agent-1');
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
    });

    it('filters internal comments from the returned ticket when the actor lacks comment.readInternal', async () => {
      // A per-user grant can give ticket.update without comment.readInternal;
      // the mutation response must not leak the notes through the back door.
      prisma.ticket.findUnique.mockResolvedValue({ id: 't1', status: 'OPEN' });
      prisma.ticket.update.mockResolvedValue({ id: 't1' });
      permissions.hasPermission.mockImplementation(
        async (_userId: string, key: string) => key !== PERMISSIONS.COMMENT_READ_INTERNAL,
      );
      await service.update('t1', { status: 'IN_PROGRESS' }, 'agent-1');
      const include = prisma.ticket.update.mock.calls[0][0].include;
      expect(include.comments.where).toEqual({ visibility: 'PUBLIC' });
    });
  });

  describe('email notification triggers (v2 #9)', () => {
    // Notification dispatch is fire-and-forget; let microtasks flush.
    const flush = () => new Promise((r) => setTimeout(r, 0));

    it('create notifies the requester (TICKET_CREATED)', async () => {
      prisma.routingRule.findUnique.mockResolvedValue(null);
      prisma.ticket.count.mockResolvedValue(0);
      prisma.ticket.create.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: 't1',
          ...data,
          requester: { name: 'Lena' },
          ticketNumber: 'INC-4109',
        }),
      );
      prisma.auditLog.create.mockResolvedValue({});
      prisma.user.findUnique.mockResolvedValue({ email: 'lena@acmecorp.com' });
      await service.create(
        { subject: 'S', description: 'D', category: 'NETWORK_VPN' },
        'req-1',
      );
      await flush();
      expect(notifications.notify).toHaveBeenCalledWith(
        'TICKET_CREATED',
        'lena@acmecorp.com',
        expect.objectContaining({ ticketNumber: 'INC-4109', recipientName: 'Lena' }),
        't1',
      );
    });

    it('assignment notifies the new assignee (TICKET_ASSIGNED)', async () => {
      prisma.ticket.findUnique.mockResolvedValue({
        id: 't1',
        status: 'OPEN',
        priority: 'LOW',
        assigneeId: null,
      });
      prisma.ticket.update.mockResolvedValue({
        id: 't1',
        assigneeId: 'agent-9',
        status: 'OPEN',
        priority: 'LOW',
        ticketNumber: 'INC-4109',
        subject: 'S',
        requester: { name: 'Lena' },
      });
      prisma.auditLog.create.mockResolvedValue({});
      prisma.user.findUnique.mockResolvedValue({
        email: 'kenji@acmecorp.com',
        name: 'Kenji',
      });
      await service.update('t1', { assigneeId: 'agent-9' }, 'agent-1');
      await flush();
      expect(notifications.notify).toHaveBeenCalledWith(
        'TICKET_ASSIGNED',
        'kenji@acmecorp.com',
        expect.objectContaining({ recipientName: 'Kenji', requesterName: 'Lena' }),
        't1',
      );
    });

    it('status change to RESOLVED notifies the requester', async () => {
      prisma.ticket.findUnique.mockResolvedValue({
        id: 't1',
        status: 'IN_PROGRESS',
        priority: 'LOW',
        assigneeId: 'agent-9',
      });
      prisma.ticket.update.mockResolvedValue({
        id: 't1',
        status: 'RESOLVED',
        assigneeId: 'agent-9',
        priority: 'LOW',
        ticketNumber: 'INC-4109',
        subject: 'S',
        requester: { name: 'Lena' },
      });
      prisma.auditLog.create.mockResolvedValue({});
      prisma.user.findUnique.mockResolvedValue({ email: 'lena@acmecorp.com' });
      await service.update('t1', { status: 'RESOLVED' }, 'agent-1');
      await flush();
      expect(notifications.notify).toHaveBeenCalledWith(
        'TICKET_STATUS_CHANGED',
        'lena@acmecorp.com',
        expect.objectContaining({ oldStatus: 'IN_PROGRESS', status: 'RESOLVED' }),
        't1',
      );
    });

    it('CLOSED is beyond Resolved and does not notify', async () => {
      prisma.ticket.findUnique.mockResolvedValue({
        id: 't1',
        status: 'RESOLVED',
        priority: 'LOW',
        assigneeId: 'agent-9',
      });
      prisma.ticket.update.mockResolvedValue({
        id: 't1',
        status: 'CLOSED',
        assigneeId: 'agent-9',
        priority: 'LOW',
        ticketNumber: 'INC-4109',
        subject: 'S',
        requester: { name: 'Lena' },
      });
      prisma.auditLog.create.mockResolvedValue({});
      await service.update('t1', { status: 'CLOSED' }, 'agent-1');
      await flush();
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('create with a routing-rule assignee also notifies the assignee', async () => {
      prisma.routingRule.findUnique.mockResolvedValue({
        team: 'NETWORK',
        assigneeId: 'agent-9',
        slaMinutes: 30,
      });
      prisma.ticket.count.mockResolvedValue(0);
      prisma.ticket.create.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: 't1',
          ...data,
          requester: { name: 'Lena' },
          ticketNumber: 'INC-4109',
        }),
      );
      prisma.auditLog.create.mockResolvedValue({});
      prisma.user.findUnique.mockResolvedValue({
        email: 'kenji@acmecorp.com',
        name: 'Kenji',
      });
      await service.create(
        { subject: 'S', description: 'D', category: 'NETWORK_VPN' },
        'req-1',
      );
      await flush();
      expect(notifications.notify).toHaveBeenCalledWith(
        'TICKET_CREATED',
        'kenji@acmecorp.com',
        expect.objectContaining({ ticketNumber: 'INC-4109' }),
        't1',
      );
      expect(notifications.notify).toHaveBeenCalledWith(
        'TICKET_ASSIGNED',
        'kenji@acmecorp.com',
        expect.objectContaining({ requesterName: 'Lena' }),
        't1',
      );
    });

    it('a failing lookup inside dispatch never rejects the caller', async () => {
      prisma.routingRule.findUnique.mockResolvedValue(null);
      prisma.ticket.count.mockResolvedValue(0);
      prisma.ticket.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 't1', ...data, requester: { name: 'Lena' } }),
      );
      prisma.auditLog.create.mockResolvedValue({});
      prisma.user.findUnique.mockRejectedValue(new Error('db blip'));
      await expect(
        service.create(
          { subject: 'S', description: 'D', category: 'NETWORK_VPN' },
          'req-1',
        ),
      ).resolves.toBeDefined();
      await flush();
      // No unhandled rejection escapes; the warning path is exercised.
    });

    it('no assignment change does not notify', async () => {
      prisma.ticket.findUnique.mockResolvedValue({
        id: 't1',
        status: 'OPEN',
        priority: 'LOW',
        assigneeId: 'agent-9',
      });
      prisma.ticket.update.mockResolvedValue({
        id: 't1',
        status: 'OPEN',
        priority: 'HIGH',
        assigneeId: 'agent-9',
        ticketNumber: 'INC-4109',
        subject: 'S',
        requester: { name: 'Lena' },
      });
      prisma.auditLog.create.mockResolvedValue({});
      await service.update('t1', { priority: 'HIGH' }, 'agent-1');
      await flush();
      expect(notifications.notify).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('throws NotFound for missing ticket', async () => {
      prisma.ticket.findUnique.mockResolvedValue(null);
      await expect(service.remove('t1')).rejects.toThrow(NotFoundException);
    });

    it('deletes existing ticket', async () => {
      prisma.ticket.findUnique.mockResolvedValue({ id: 't1' });
      prisma.ticket.delete.mockResolvedValue({});
      await expect(service.remove('t1')).resolves.toBe(true);
    });

    it('removes the deleted ticket from the search index (V3-5)', async () => {
      prisma.ticket.findUnique.mockResolvedValue({ id: 't1' });
      prisma.ticket.delete.mockResolvedValue({});
      await service.remove('t1');
      expect(searchIndexer.search.unindex).toHaveBeenCalledWith('ticket', 't1');
    });
  });

  describe('search index sync (V3-5)', () => {
    it('create reindexes the new ticket', async () => {
      prisma.routingRule.findUnique.mockResolvedValue(null);
      prisma.ticket.count.mockResolvedValue(0);
      prisma.ticket.create.mockResolvedValue({ id: 't-new', ticketNumber: 'INC-4109' });
      prisma.auditLog.create.mockResolvedValue({});
      prisma.user.findUnique.mockResolvedValue({ email: 'r@x.com' });
      prisma.user.findMany.mockResolvedValue([]);
      await service.create(
        { subject: 's', description: 'd', category: 'NETWORK_VPN' },
        'req-1',
      );
      expect(searchIndexer.indexTicket).toHaveBeenCalledWith('t-new');
    });

    it('update reindexes the ticket', async () => {
      prisma.ticket.findUnique.mockResolvedValue({
        id: 't1', status: 'OPEN', priority: 'LOW', assigneeId: null,
      });
      prisma.ticket.update.mockResolvedValue({});
      prisma.auditLog.create.mockResolvedValue({});
      prisma.user.findMany.mockResolvedValue([]);
      await service.update('t1', { status: 'CLOSED' }, 'agent-1');
      expect(searchIndexer.indexTicket).toHaveBeenCalledWith('t1');
    });
  });

  describe('bulkUpdate', () => {
    it('updates each ticket', async () => {
      prisma.ticket.findUnique.mockResolvedValue({
        id: 'x',
        status: 'OPEN',
        priority: 'LOW',
        assigneeId: null,
      });
      prisma.ticket.update.mockResolvedValue({});
      prisma.auditLog.create.mockResolvedValue({});
      await expect(
        service.bulkUpdate(['t1', 't2'], { status: 'CLOSED' }, 'agent-1'),
      ).resolves.toBe(true);
      expect(prisma.ticket.update).toHaveBeenCalledTimes(2);
    });
  });

  describe('comments', () => {
    it('addComment throws NotFound for missing ticket', async () => {
      prisma.ticket.findUnique.mockResolvedValue(null);
      await expect(
        service.addComment('t1', 'body', 'PUBLIC', 'u1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('addComment blocks internal notes without permission', async () => {
      prisma.ticket.findUnique.mockResolvedValue({ id: 't1' });
      permissions.hasPermission.mockResolvedValue(false);
      await expect(
        service.addComment('t1', 'body', 'INTERNAL', 'u1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('addComment allows internal notes with permission', async () => {
      prisma.ticket.findUnique.mockResolvedValue({ id: 't1' });
      permissions.hasPermission.mockResolvedValue(true);
      prisma.comment.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'c1', ...data }),
      );
      prisma.auditLog.create.mockResolvedValue({});
      const comment = await service.addComment(
        't1',
        'body',
        'INTERNAL',
        'agent-1',
      );
      expect(comment.visibility).toBe('INTERNAL');
    });

    it('a bus failure never fails the write that triggered the event', async () => {
      prisma.ticket.findUnique.mockResolvedValue({ id: 't1', ticketNumber: 'INC-1' });
      prisma.comment.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'c1', ...data }),
      );
      prisma.auditLog.create.mockResolvedValue({});
      // Once: the throwing implementation would otherwise leak into later
      // tests (clearAllMocks clears calls, not implementations).
      eventBus.publish.mockImplementationOnce(() => {
        throw new Error('bus down');
      });
      await expect(
        service.addComment('t1', 'body', 'PUBLIC', 'u1'),
      ).resolves.toMatchObject({ id: 'c1' });
    });

    it('addComment emits a comment.added event carrying the row scope', async () => {
      prisma.ticket.findUnique.mockResolvedValue({
        id: 't1',
        ticketNumber: 'INC-1',
        requesterId: 'r1',
        assigneeId: 'a1',
      });
      permissions.hasPermission.mockResolvedValue(true);
      prisma.comment.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'c1', ...data }),
      );
      prisma.auditLog.create.mockResolvedValue({});
      await service.addComment('t1', 'body', 'INTERNAL', 'agent-1');
      expect(eventBus.publish).toHaveBeenCalledWith(
        expect.objectContaining({
          type: REALTIME_EVENTS.COMMENT_ADDED,
          ticketId: 't1',
          ticketNumber: 'INC-1',
          requesterId: 'r1',
          assigneeId: 'a1',
          isInternal: true,
        }),
        'ticket',
      );
    });

    it('editComment allows owner', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c1',
        authorId: 'u1',
      });
      prisma.comment.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'c1', ...data }),
      );
      const comment = await service.editComment('c1', 'new body', 'u1');
      expect(comment.edited).toBe(true);
    });

    it('editComment blocks non-owner without permission', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c1',
        authorId: 'other',
      });
      permissions.hasPermission.mockResolvedValue(false);
      await expect(
        service.editComment('c1', 'x', 'u1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('editComment allows privileged editor', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c1',
        authorId: 'other',
      });
      permissions.hasPermission.mockResolvedValue(true);
      prisma.comment.update.mockResolvedValue({ id: 'c1' });
      await expect(service.editComment('c1', 'x', 'admin-1')).resolves.toBeTruthy();
    });

    it('editComment throws NotFound for missing comment', async () => {
      prisma.comment.findUnique.mockResolvedValue(null);
      await expect(
        service.editComment('nope', 'x', 'u1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('deleteComment requires permission', async () => {
      permissions.hasPermission.mockResolvedValue(false);
      await expect(
        service.deleteComment('c1', 'u1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('deleteComment deletes with permission', async () => {
      permissions.hasPermission.mockResolvedValue(true);
      prisma.comment.delete.mockResolvedValue({});
      await expect(service.deleteComment('c1', 'admin-1')).resolves.toBe(true);
    });
  });

  describe('subtasks', () => {
    it('addSubtask throws NotFound for missing ticket', async () => {
      prisma.ticket.findUnique.mockResolvedValue(null);
      await expect(
        service.addSubtask('t1', 'task', 'u1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('addSubtask inherits ticket assignee', async () => {
      prisma.ticket.findUnique.mockResolvedValue({ id: 't1', assigneeId: 'a1' });
      prisma.subtask.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 's1', ...data }),
      );
      prisma.auditLog.create.mockResolvedValue({});
      const subtask = await service.addSubtask('t1', 'task', 'agent-1');
      expect(subtask.assigneeId).toBe('a1');
    });

    it('toggleSubtask throws NotFound for missing subtask', async () => {
      prisma.subtask.findUnique.mockResolvedValue(null);
      await expect(
        service.toggleSubtask('s1', true, 'u1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('toggleSubtask updates and logs', async () => {
      prisma.subtask.findUnique.mockResolvedValue({
        id: 's1',
        ticketId: 't1',
        title: 'task',
      });
      prisma.subtask.update.mockResolvedValue({ id: 's1', completed: true });
      prisma.auditLog.create.mockResolvedValue({});
      await service.toggleSubtask('s1', true, 'agent-1');
      expect(prisma.auditLog.create).toHaveBeenCalledOnce();
    });

    it('removeSubtask deletes', async () => {
      prisma.subtask.delete.mockResolvedValue({});
      await expect(service.removeSubtask('s1')).resolves.toBe(true);
    });
  });

  describe('tickSla', () => {
    it('decrements remaining minutes for open tickets', async () => {
      prisma.ticket.updateMany.mockResolvedValue({ count: 3 });
      await expect(service.tickSla()).resolves.toBe(true);
      expect(prisma.ticket.updateMany).toHaveBeenCalledOnce();
    });
  });
});
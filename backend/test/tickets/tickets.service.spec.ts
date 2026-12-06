import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { TicketsService } from '../../src/tickets/tickets.service';
import { createPrismaMock } from '../helpers';

describe('TicketsService', () => {
  const prisma = createPrismaMock();
  const permissions = {
    hasPermission: vi.fn(),
  };
  let service: TicketsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new TicketsService(prisma as any, permissions as any);
  });

  describe('findAll', () => {
    it('agents see all tickets', async () => {
      permissions.hasPermission.mockResolvedValue(true);
      prisma.ticket.findMany.mockResolvedValue([]);
      await service.findAll({}, 'agent-1');
      const where = prisma.ticket.findMany.mock.calls[0][0].where;
      expect(where.requesterId).toBeUndefined();
    });

    it('requesters are scoped to their own tickets', async () => {
      permissions.hasPermission.mockResolvedValue(false);
      prisma.ticket.findMany.mockResolvedValue([]);
      await service.findAll({}, 'req-1');
      const where = prisma.ticket.findMany.mock.calls[0][0].where;
      expect(where.requesterId).toBe('req-1');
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
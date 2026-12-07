import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PermissionsService } from '../../src/permissions/permissions.service';
import { PERMISSIONS, ROLE_PERMISSIONS } from '../../src/permissions/permission-keys';
import { createPrismaMock } from '../helpers';

describe('PermissionsService', () => {
  const prisma = createPrismaMock();
  let service: PermissionsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PermissionsService(prisma as any);
  });

  describe('getEffectivePermissions', () => {
    it('returns role baseline plus explicit grants, deduped', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', role: 'AGENT' });
      prisma.permissionAssignment.findMany.mockResolvedValue([
        { permission: { key: PERMISSIONS.TICKET_READ } }, // duplicate of baseline
        { permission: { key: PERMISSIONS.USER_MANAGE } }, // extra
      ]);
      const perms = await service.getEffectivePermissions('u1');
      expect(perms).toContain(PERMISSIONS.TICKET_READ);
      expect(perms).toContain(PERMISSIONS.USER_MANAGE);
      expect(perms.filter((p) => p === PERMISSIONS.TICKET_READ)).toHaveLength(1);
    });

    it('returns empty array for unknown user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.permissionAssignment.findMany.mockResolvedValue([]);
      await expect(service.getEffectivePermissions('ghost')).resolves.toEqual([]);
    });

    it('handles unknown role gracefully', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', role: 'GUEST' });
      prisma.permissionAssignment.findMany.mockResolvedValue([]);
      await expect(service.getEffectivePermissions('u1')).resolves.toEqual([]);
    });
  });

  describe('hasPermission', () => {
    it('returns true when permission is in effective set', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', role: 'ADMIN' });
      prisma.permissionAssignment.findMany.mockResolvedValue([]);
      await expect(
        service.hasPermission('u1', PERMISSIONS.USER_MANAGE),
      ).resolves.toBe(true);
    });

    it('returns false when permission is missing', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', role: 'REQUESTER' });
      prisma.permissionAssignment.findMany.mockResolvedValue([]);
      await expect(
        service.hasPermission('u1', PERMISSIONS.USER_MANAGE),
      ).resolves.toBe(false);
    });
  });

  describe('grant', () => {
    it('upserts the permission then the assignment', async () => {
      prisma.permission.upsert.mockResolvedValue({ id: 'p1', key: 'x.y' });
      prisma.permissionAssignment.upsert.mockResolvedValue({ id: 'a1' });
      await service.grant('u1', 'x.y');
      expect(prisma.permission.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ create: { key: 'x.y' } }),
      );
      expect(prisma.permissionAssignment.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: { userId: 'u1', permissionId: 'p1' },
        }),
      );
    });
  });

  describe('revoke', () => {
    it('returns revoked:false when permission unknown', async () => {
      prisma.permission.findUnique.mockResolvedValue(null);
      await expect(service.revoke('u1', 'nope')).resolves.toEqual({
        revoked: false,
      });
    });

    it('deletes assignments when permission exists', async () => {
      prisma.permission.findUnique.mockResolvedValue({ id: 'p1' });
      prisma.permissionAssignment.deleteMany.mockResolvedValue({ count: 1 });
      await expect(service.revoke('u1', 'x.y')).resolves.toEqual({
        revoked: true,
      });
      expect(prisma.permissionAssignment.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'u1', permissionId: 'p1' },
      });
    });
  });

  describe('listPermissions / listUserGrants', () => {
    it('lists permissions ordered by key', async () => {
      prisma.permission.findMany.mockResolvedValue([{ key: 'a' }]);
      await expect(service.listPermissions()).resolves.toEqual([{ key: 'a' }]);
      expect(prisma.permission.findMany).toHaveBeenCalledWith({
        orderBy: { key: 'asc' },
      });
    });

    it('maps user grants to permission keys', async () => {
      prisma.permissionAssignment.findMany.mockResolvedValue([
        { permission: { key: 'a' } },
        { permission: { key: 'b' } },
      ]);
      await expect(service.listUserGrants('u1')).resolves.toEqual(['a', 'b']);
    });
  });

  describe('role grants / user grant overview (v2 #16)', () => {
    it('groups role grants by role', async () => {
      prisma.rolePermission.findMany.mockResolvedValue([
        { role: 'ADMIN', permission: { key: 'ticket.read' } },
        { role: 'AGENT', permission: { key: 'ticket.read' } },
        { role: 'AGENT', permission: { key: 'macro.read' } },
        { role: 'REQUESTER', permission: { key: 'ticket.create' } },
      ]);
      await expect(service.listRoleGrants()).resolves.toEqual({
        ADMIN: ['ticket.read'],
        AGENT: ['ticket.read', 'macro.read'],
        REQUESTER: ['ticket.create'],
      });
    });

    it('maps users with their explicit grant keys', async () => {
      prisma.user.findMany.mockResolvedValue([
        {
          id: 'u1',
          name: 'Ana',
          email: 'ana@x.com',
          role: 'AGENT',
          active: true,
          permissions: [{ permission: { key: 'email.outboxRead' } }],
        },
      ]);
      await expect(service.listUserGrantOverview()).resolves.toEqual([
        {
          id: 'u1',
          name: 'Ana',
          email: 'ana@x.com',
          role: 'AGENT',
          active: true,
          grants: ['email.outboxRead'],
        },
      ]);
    });
  });

  it('ADMIN role has every permission key', () => {
    expect(ROLE_PERMISSIONS.ADMIN).toEqual(Object.values(PERMISSIONS));
  });
});
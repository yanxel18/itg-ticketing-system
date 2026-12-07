import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ROLE_PERMISSIONS } from './permission-keys';

@Injectable()
export class PermissionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Effective permissions = role baseline + explicit user assignments.
   */
  async getEffectivePermissions(userId: string): Promise<string[]> {
    const [user, assignments] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId } }),
      this.prisma.permissionAssignment.findMany({
        where: { userId },
        include: { permission: true },
      }),
    ]);
    if (!user) return [];
    const roleGrants = ROLE_PERMISSIONS[user.role] ?? [];
    const extra = assignments.map((a) => a.permission.key);
    return Array.from(new Set([...roleGrants, ...extra]));
  }

  async hasPermission(userId: string, permissionKey: string): Promise<boolean> {
    const perms = await this.getEffectivePermissions(userId);
    return perms.includes(permissionKey);
  }

  /** Grant an extra permission to a specific user. */
  async grant(userId: string, permissionKey: string) {
    const permission = await this.prisma.permission.upsert({
      where: { key: permissionKey },
      update: {},
      create: { key: permissionKey },
    });
    return this.prisma.permissionAssignment.upsert({
      where: {
        userId_permissionId: { userId, permissionId: permission.id },
      },
      update: {},
      create: { userId, permissionId: permission.id },
    });
  }

  /** Revoke an explicit user-level grant (role baseline is untouched). */
  async revoke(userId: string, permissionKey: string) {
    const permission = await this.prisma.permission.findUnique({
      where: { key: permissionKey },
    });
    if (!permission) return { revoked: false };
    await this.prisma.permissionAssignment.deleteMany({
      where: { userId, permissionId: permission.id },
    });
    return { revoked: true };
  }

  /** List all permission keys known to the system. */
  async listPermissions() {
    return this.prisma.permission.findMany({ orderBy: { key: 'asc' } });
  }

  /**
   * Role baseline grants as actually stored in the DB (the Settings page
   * shows these; ROLE_PERMISSIONS in code remains the enforced baseline).
   */
  async listRoleGrants() {
    const rows = await this.prisma.rolePermission.findMany({
      include: { permission: true },
      orderBy: { role: 'asc' },
    });
    const result: Record<string, string[]> = { ADMIN: [], AGENT: [], REQUESTER: [] };
    for (const row of rows) {
      result[row.role]?.push(row.permission.key);
    }
    return result;
  }

  /** List users with their explicit grant keys (Settings → Permissions). */
  async listUserGrantOverview() {
    const users = await this.prisma.user.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        permissions: { select: { permission: { select: { key: true } } } },
      },
    });
    return users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      active: u.active,
      grants: u.permissions.map((p) => p.permission.key),
    }));
  }

  /** List explicit grants for a user. */
  async listUserGrants(userId: string) {
    const assignments = await this.prisma.permissionAssignment.findMany({
      where: { userId },
      include: { permission: true },
    });
    return assignments.map((a) => a.permission.key);
  }
}
/**
 * Seed profile gating (TODO_V5 V5-3).
 *
 * The seed is a script, but its two profiles are the pilot's data contract:
 * a clean DB receives the bootstrap admin plus configuration data (permissions,
 * role baselines, reference values, templates) and nothing else, while the
 * demo roster exists only when SEED_DEMO_DATA=true. These tests drive
 * seedDatabase with the mocked Prisma client so the gating is pinned without
 * a database; the runtime path is verified separately against scratch
 * containers (see TODO_V5.md).
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import * as bcrypt from 'bcryptjs';
import type { PrismaClient } from '@prisma/client';
import { createPrismaMock, PrismaMock } from '../helpers';
import { seedDatabase, optionsFromEnv, SeedOptions } from '../../prisma/seed';
import { PERMISSIONS, ROLE_PERMISSIONS } from '../../src/permissions/permission-keys';

const CLEAN_ADMIN: SeedOptions['admin'] = {
  username: 'ops.admin',
  email: 'ops.admin@localhost',
  name: 'Ops Admin',
  password: 'Pilot-s3cret!',
};

function freshMock(): PrismaMock {
  const prisma = createPrismaMock();
  // id = key, so role-permission grants can be mapped back to their key.
  prisma.permission.upsert.mockImplementation(async ({ where }: any) => ({ id: where.key }));
  prisma.rolePermission.upsert.mockResolvedValue({});
  prisma.referenceValue.upsert.mockResolvedValue({});
  prisma.emailTemplate.upsert.mockResolvedValue({});
  prisma.user.upsert.mockResolvedValue({ id: 'demo-user' });
  prisma.user.create.mockResolvedValue({ id: 'created-admin' });
  prisma.ticket.create.mockResolvedValue({ id: 'ticket' });
  prisma.comment.create.mockResolvedValue({});
  prisma.subtask.create.mockResolvedValue({});
  prisma.auditLog.create.mockResolvedValue({});
  prisma.user.count.mockResolvedValue(0);
  prisma.ticket.count.mockResolvedValue(0);
  return prisma;
}

const asClient = (prisma: PrismaMock) => prisma as unknown as PrismaClient;

describe('seedDatabase profile gating', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it('clean profile: creates the bootstrap admin and configuration data only', async () => {
    const prisma = freshMock();
    await seedDatabase(asClient(prisma), { demoData: false, admin: CLEAN_ADMIN });

    expect(prisma.user.create).toHaveBeenCalledTimes(1);
    const created = prisma.user.create.mock.calls[0][0].data;
    expect(created.username).toBe('ops.admin');
    expect(created.email).toBe('ops.admin@localhost');
    expect(created.role).toBe('ADMIN');
    // The password is hashed, never stored in the clear.
    expect(created.passwordHash).not.toBe(CLEAN_ADMIN!.password);
    expect(bcrypt.compareSync(CLEAN_ADMIN!.password, created.passwordHash)).toBe(true);

    // No demo staff, macros, routing rules or tickets.
    expect(prisma.user.upsert).not.toHaveBeenCalled();
    expect(prisma.macro.upsert).not.toHaveBeenCalled();
    expect(prisma.routingRule.upsert).not.toHaveBeenCalled();
    expect(prisma.ticket.create).not.toHaveBeenCalled();
    expect(prisma.comment.create).not.toHaveBeenCalled();

    // Configuration data is always present, and the seed's catalog must stay
    // in lockstep with the canonical key list: a key forgotten here can never
    // be granted to anyone, in any role.
    const upsertedKeys = prisma.permission.upsert.mock.calls.map(
      ([arg]: any) => arg.where.key,
    );
    expect([...upsertedKeys].sort()).toEqual(Object.values(PERMISSIONS).sort());
    const grantsByRole: Record<string, string[]> = { ADMIN: [], AGENT: [], REQUESTER: [] };
    for (const [arg] of prisma.rolePermission.upsert.mock.calls as any[]) {
      const { role, permissionId } = arg.where.role_permissionId;
      grantsByRole[role].push(permissionId);
    }
    for (const role of Object.keys(ROLE_PERMISSIONS)) {
      expect([...grantsByRole[role]].sort()).toEqual([...ROLE_PERMISSIONS[role]].sort());
    }
    expect(prisma.referenceValue.upsert).toHaveBeenCalledTimes(20);
    expect(prisma.emailTemplate.upsert).toHaveBeenCalledTimes(3);
  });

  it('clean profile: an existing admin makes the seed a no-op, password not required', async () => {
    const prisma = freshMock();
    prisma.user.count.mockResolvedValue(1);
    await seedDatabase(asClient(prisma), { demoData: false });

    expect(prisma.user.count).toHaveBeenCalledWith({ where: { role: 'ADMIN' } });
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.upsert).not.toHaveBeenCalled();
  });

  it('clean profile: refuses to create an admin without SEED_ADMIN_PASSWORD', async () => {
    const prisma = freshMock();
    prisma.user.count.mockResolvedValue(0);
    await expect(seedDatabase(asClient(prisma), { demoData: false })).rejects.toThrow(
      /SEED_ADMIN_PASSWORD/,
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('demo profile: seeds the full roster including tickets', async () => {
    const prisma = freshMock();
    await seedDatabase(asClient(prisma), { demoData: true });

    expect(prisma.user.upsert).toHaveBeenCalledTimes(9);
    // The admin bootstrap path (count + create) is demo-exclusive.
    expect(prisma.user.count).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.ticket.create).toHaveBeenCalledTimes(10);
    expect(prisma.macro.upsert).toHaveBeenCalledTimes(4);
    expect(prisma.routingRule.upsert).toHaveBeenCalledTimes(6);

    // Demo users carry the documented demo password.
    const firstUpsert = prisma.user.upsert.mock.calls[0][0];
    expect(bcrypt.compareSync('Passw0rd!', firstUpsert.create.passwordHash)).toBe(true);
  });

  it('demo profile: existing tickets are left untouched', async () => {
    const prisma = freshMock();
    prisma.ticket.count.mockResolvedValue(5);
    await seedDatabase(asClient(prisma), { demoData: true });

    expect(prisma.ticket.create).not.toHaveBeenCalled();
    expect(prisma.comment.create).not.toHaveBeenCalled();
    expect(prisma.user.upsert).toHaveBeenCalledTimes(9);
  });
});

describe('optionsFromEnv', () => {
  it('defaults to the clean profile with a blank admin password', () => {
    const options = optionsFromEnv({} as NodeJS.ProcessEnv);
    expect(options.demoData).toBe(false);
    expect(options.admin!.username).toBe('admin');
    expect(options.admin!.email).toBe('admin@localhost');
    expect(options.admin!.password).toBe('');
  });

  it('maps the SEED_* surface and trims identifiers', () => {
    const options = optionsFromEnv({
      SEED_DEMO_DATA: 'true',
      SEED_ADMIN_USERNAME: '  ops.admin  ',
      SEED_ADMIN_EMAIL: 'ops.admin@corp.example',
      SEED_ADMIN_NAME: 'Ops',
      SEED_ADMIN_PASSWORD: 'x',
    } as unknown as NodeJS.ProcessEnv);
    expect(options.demoData).toBe(true);
    expect(options.admin).toEqual({
      username: 'ops.admin',
      email: 'ops.admin@corp.example',
      name: 'Ops',
      password: 'x',
    });
  });

  it('only the exact string "true" enables the demo profile', () => {
    expect(optionsFromEnv({ SEED_DEMO_DATA: '1' } as NodeJS.ProcessEnv).demoData).toBe(false);
    expect(optionsFromEnv({ SEED_DEMO_DATA: 'TRUE' } as NodeJS.ProcessEnv).demoData).toBe(false);
  });
});

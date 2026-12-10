import { vi } from 'vitest';

/**
 * Minimal in-memory Prisma mock factory. Each model gets the methods used
 * by the services; tests can override behavior per-case.
 */
export function createPrismaMock() {
  const model = () => ({
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
    upsert: vi.fn(),
    count: vi.fn(),
  });
  return {
    user: model(),
    ticket: model(),
    comment: model(),
    subtask: model(),
    auditLog: model(),
    macro: model(),
    routingRule: model(),
    permission: model(),
    permissionAssignment: model(),
    smtpSettings: model(),
    emailTemplate: model(),
    emailMessage: model(),
    rolePermission: model(),
    referenceValue: model(),
    systemSettings: model(),
    notification: model(),
    // Raw-SQL entry points used by DB-side aggregation (analytics V3-7).
    $queryRaw: vi.fn().mockResolvedValue([]),
    $queryRawUnsafe: vi.fn().mockResolvedValue([]),
  };
}

export type PrismaMock = ReturnType<typeof createPrismaMock>;
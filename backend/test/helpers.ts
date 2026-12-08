import { vi } from 'vitest';

/**
 * Minimal in-memory Prisma mock factory. Each model gets the methods used
 * by the services; tests can override behavior per-case.
 */
export function createPrismaMock() {
  const model = () => ({
    findUnique: vi.fn(),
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
  };
}

export type PrismaMock = ReturnType<typeof createPrismaMock>;
import { describe, it, expect, beforeEach } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { RoutingService } from '../../src/routing/routing.service';
import { createPrismaMock } from '../helpers';

describe('RoutingService', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: RoutingService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new RoutingService(prisma as any);
  });

  it('findAll orders routing rules by category', async () => {
    await service.findAll();
    expect(prisma.routingRule.findMany).toHaveBeenCalledWith({
      orderBy: { category: 'asc' },
    });
  });

  it('upsert updates an existing rule for the category', async () => {
    prisma.routingRule.findUnique.mockResolvedValue({ id: 'r1', category: 'HARDWARE' });
    await service.upsert('HARDWARE', 'Field Ops', 240, 'u1');
    expect(prisma.routingRule.update).toHaveBeenCalledWith({
      where: { category: 'HARDWARE' },
      data: { team: 'Field Ops', slaMinutes: 240, assigneeId: 'u1' },
    });
    expect(prisma.routingRule.create).not.toHaveBeenCalled();
  });

  it('upsert creates a rule when none exists', async () => {
    prisma.routingRule.findUnique.mockResolvedValue(null);
    await service.upsert('NETWORK', 'Infra', 60);
    expect(prisma.routingRule.create).toHaveBeenCalledWith({
      data: { category: 'NETWORK', team: 'Infra', slaMinutes: 60, assigneeId: null },
    });
    expect(prisma.routingRule.update).not.toHaveBeenCalled();
  });

  it('remove deletes an existing rule', async () => {
    prisma.routingRule.findUnique.mockResolvedValue({ id: 'r1' });
    await expect(service.remove('r1')).resolves.toBe(true);
    expect(prisma.routingRule.delete).toHaveBeenCalledWith({ where: { id: 'r1' } });
  });

  it('remove throws NotFoundException for a missing rule', async () => {
    prisma.routingRule.findUnique.mockResolvedValue(null);
    await expect(service.remove('missing')).rejects.toThrow(NotFoundException);
    expect(prisma.routingRule.delete).not.toHaveBeenCalled();
  });
});
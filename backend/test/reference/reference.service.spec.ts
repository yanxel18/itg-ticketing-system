import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ReferenceService } from '../../src/reference/reference.service';
import { createPrismaMock } from '../helpers';

describe('ReferenceService', () => {
  const prisma = createPrismaMock();
  let service: ReferenceService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ReferenceService(prisma as any);
  });

  describe('onModuleInit', () => {
    it('upserts all built-in defaults', async () => {
      prisma.referenceValue.upsert.mockResolvedValue({});
      await service.onModuleInit();
      // 6 statuses + 4 priorities + 6 categories + 4 environments
      expect(prisma.referenceValue.upsert).toHaveBeenCalledTimes(20);
    });
  });

  describe('findAll', () => {
    it('orders by kind then sortOrder', async () => {
      prisma.referenceValue.findMany.mockResolvedValue([]);
      await service.findAll();
      expect(prisma.referenceValue.findMany).toHaveBeenCalledWith({
        where: undefined,
        orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { key: 'asc' }],
      });
    });

    it('filters by kind when provided', async () => {
      prisma.referenceValue.findMany.mockResolvedValue([]);
      await service.findAll('CATEGORY' as any);
      expect(prisma.referenceValue.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { kind: 'CATEGORY' } }),
      );
    });
  });

  describe('create', () => {
    it('uppercases and trims the key', async () => {
      prisma.referenceValue.findUnique.mockResolvedValue(null);
      prisma.referenceValue.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'r1', ...data }),
      );
      const rv = await service.create({ kind: 'CATEGORY' as any, key: '  facilities_mgmt ' });
      expect(rv.key).toBe('FACILITIES_MGMT');
    });

    it('rejects invalid keys', async () => {
      await expect(
        service.create({ kind: 'CATEGORY' as any, key: 'bad key!' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects duplicate keys per kind', async () => {
      prisma.referenceValue.findUnique.mockResolvedValue({ id: 'r1' });
      await expect(
        service.create({ kind: 'CATEGORY' as any, key: 'NETWORK_VPN' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('update', () => {
    it('throws NotFound for missing value', async () => {
      prisma.referenceValue.findUnique.mockResolvedValue(null);
      await expect(service.update('r1', { label: 'x' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('trims label on update', async () => {
      prisma.referenceValue.findUnique.mockResolvedValue({ id: 'r1' });
      prisma.referenceValue.update.mockResolvedValue({ id: 'r1', label: 'x' });
      await service.update('r1', { label: '  x  ' });
      expect(prisma.referenceValue.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ label: 'x' }) }),
      );
    });
  });

  describe('archive / restore', () => {
    it('archive sets active=false', async () => {
      prisma.referenceValue.findUnique.mockResolvedValue({ id: 'r1' });
      prisma.referenceValue.update.mockResolvedValue({ id: 'r1', active: false });
      await service.archive('r1');
      expect(prisma.referenceValue.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { active: false } }),
      );
    });

    it('restore sets active=true', async () => {
      prisma.referenceValue.findUnique.mockResolvedValue({ id: 'r1' });
      prisma.referenceValue.update.mockResolvedValue({ id: 'r1', active: true });
      await service.restore('r1');
      expect(prisma.referenceValue.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { active: true } }),
      );
    });

    it('archive throws NotFound for missing value', async () => {
      prisma.referenceValue.findUnique.mockResolvedValue(null);
      await expect(service.archive('missing')).rejects.toThrow(NotFoundException);
    });
  });
});
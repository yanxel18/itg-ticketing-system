import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { MacrosService } from '../../src/macros/macros.service';
import { createPrismaMock } from '../helpers';

describe('MacrosService', () => {
  const prisma = createPrismaMock();
  let service: MacrosService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new MacrosService(prisma as any);
  });

  it('findAll orders by shortcut', async () => {
    prisma.macro.findMany.mockResolvedValue([]);
    await service.findAll();
    expect(prisma.macro.findMany).toHaveBeenCalledWith({
      orderBy: { shortcut: 'asc' },
    });
  });

  describe('create', () => {
    it('creates a macro', async () => {
      prisma.macro.findUnique.mockResolvedValue(null);
      prisma.macro.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'm1', ...data }),
      );
      const macro = await service.create('Greeting', '/hi', 'Hello!');
      expect(macro.shortcut).toBe('/hi');
    });

    it('throws ConflictException on duplicate shortcut', async () => {
      prisma.macro.findUnique.mockResolvedValue({ id: 'm1' });
      await expect(
        service.create('Greeting', '/hi', 'Hello!'),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('update', () => {
    it('throws NotFound for missing macro', async () => {
      prisma.macro.findUnique.mockResolvedValue(null);
      await expect(service.update('m1', { body: 'x' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('updates existing macro', async () => {
      prisma.macro.findUnique.mockResolvedValue({ id: 'm1' });
      prisma.macro.update.mockResolvedValue({ id: 'm1', body: 'x' });
      await expect(service.update('m1', { body: 'x' })).resolves.toBeTruthy();
    });
  });

  describe('remove', () => {
    it('throws NotFound for missing macro', async () => {
      prisma.macro.findUnique.mockResolvedValue(null);
      await expect(service.remove('m1')).rejects.toThrow(NotFoundException);
    });

    it('deletes existing macro', async () => {
      prisma.macro.findUnique.mockResolvedValue({ id: 'm1' });
      prisma.macro.delete.mockResolvedValue({});
      await expect(service.remove('m1')).resolves.toBe(true);
    });
  });
});
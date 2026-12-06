import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { UsersService } from '../../src/users/users.service';
import { createPrismaMock } from '../helpers';

describe('UsersService', () => {
  const prisma = createPrismaMock();
  let service: UsersService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new UsersService(prisma as any);
  });

  it('findAll orders by name', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    await service.findAll();
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      orderBy: { name: 'asc' },
    });
  });

  it('findAgents filters active ADMIN/AGENT users', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    await service.findAgents();
    const args = prisma.user.findMany.mock.calls[0][0];
    expect(args.where.role.in).toEqual(['ADMIN', 'AGENT']);
    expect(args.where.active).toBe(true);
  });

  describe('create', () => {
    it('hashes password and creates user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'u1', ...data }),
      );
      const user = await service.create(
        'a@b.com',
        'A',
        'password123',
        'AGENT',
        'Eng',
      );
      expect(user.email).toBe('a@b.com');
      expect(user.passwordHash).not.toBe('password123');
    });

    it('throws ConflictException on duplicate email', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      await expect(
        service.create('a@b.com', 'A', 'password123', 'AGENT'),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects invalid email addresses', async () => {
      await expect(
        service.create('nope', 'A', 'password123', 'AGENT'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects short passwords', async () => {
      await expect(
        service.create('a@b.com', 'A', 'pw', 'AGENT'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('update', () => {
    it('throws NotFound for missing user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.update('u1', { name: 'X' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('converts password to passwordHash', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      prisma.user.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'u1', ...data }),
      );
      const user: any = await service.update('u1', {
        password: 'newpassword',
      });
      expect(user.passwordHash).toBeDefined();
      expect(user.password).toBeUndefined();
    });

    it('rejects short passwords on update', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      await expect(service.update('u1', { password: 'short' })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('remove', () => {
    it('throws NotFound for missing user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.remove('u1')).rejects.toThrow(NotFoundException);
    });

    it('deletes existing user', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      prisma.user.delete.mockResolvedValue({});
      await expect(service.remove('u1')).resolves.toBe(true);
    });
  });
});
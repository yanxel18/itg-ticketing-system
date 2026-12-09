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

  const baseCreate = {
    email: 'a@b.com',
    username: 'au0000001',
    name: 'A',
    password: 'password123',
    role: 'AGENT',
    title: 'Eng',
  };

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
    it('hashes password and creates user with defaults', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'u1', ...data }),
      );
      const user = await service.create(baseCreate);
      expect(user.email).toBe('a@b.com');
      expect(user.passwordHash).not.toBe('password123');
      expect(user.base).toBe('JTY');
      expect(user.role).toBe('AGENT');
    });

    it('persists trimmed username and base when provided', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'u1', ...data }),
      );
      const user = await service.create({
        ...baseCreate,
        username: ' jt0191340 ',
        base: 'CCTY',
      });
      expect(user.username).toBe('jt0191340');
      expect(user.base).toBe('CCTY');
    });

    it('rejects a blank or missing username rather than storing an unusable account', async () => {
      // Sign-in looks accounts up by username. Storing `null` here would
      // create an account that can never authenticate, with no error at
      // creation time — the failure would only appear at first sign-in.
      await expect(
        service.create({ ...baseCreate, username: '   ' }),
      ).rejects.toThrow(BadRequestException);
      const { username: _omitted, ...withoutUsername } = baseCreate;
      await expect(service.create(withoutUsername as any)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('throws ConflictException on duplicate email', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      await expect(service.create(baseCreate)).rejects.toThrow(
        ConflictException,
      );
    });

    it('throws ConflictException on duplicate username', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(null) // email check
        .mockResolvedValueOnce({ id: 'u2' }); // username check
      await expect(
        service.create({ ...baseCreate, username: 'jt0191340' }),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects invalid email addresses', async () => {
      await expect(
        service.create({ ...baseCreate, email: 'nope' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects short passwords', async () => {
      await expect(
        service.create({ ...baseCreate, password: 'pw' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects blank full names', async () => {
      await expect(
        service.create({ ...baseCreate, name: '   ' }),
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

    it('only sends provided fields to prisma', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'a@b.com',
        username: 'old',
        name: 'Old Name',
      });
      prisma.user.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'u1', ...data }),
      );
      await service.update('u1', { active: false });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { active: false },
      });
    });

    it('validates and normalizes a new email', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce({ id: 'u1', email: 'a@b.com' })
        .mockResolvedValueOnce(null); // email clash check
      prisma.user.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'u1', ...data }),
      );
      const user: any = await service.update('u1', {
        email: ' New@X.com ',
      });
      expect(user.email).toBe('new@x.com');
    });

    it('rejects an email that collides with another user', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce({ id: 'u1', email: 'a@b.com' })
        .mockResolvedValueOnce({ id: 'u2' });
      await expect(
        service.update('u1', { email: 'taken@x.com' }),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects a blank username on update rather than locking the account out', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'a@b.com',
        username: 'jt1',
      });
      // Blanking the username would leave an account that can never sign in,
      // with nothing on screen to explain it. Same invariant as `create`.
      await expect(service.update('u1', { username: '  ' })).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('stores a trimmed username on update', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce({ id: 'u1', email: 'a@b.com', username: 'jt1' })
        .mockResolvedValueOnce(null); // no clash
      prisma.user.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'u1', ...data }),
      );
      const user: any = await service.update('u1', { username: ' jt0191340 ' });
      expect(user.username).toBe('jt0191340');
    });

    it('rejects a username that collides with another user', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce({ id: 'u1', email: 'a@b.com', username: 'a' })
        .mockResolvedValueOnce({ id: 'u2' });
      await expect(
        service.update('u1', { username: 'taken' }),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects blank full names on update', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      await expect(service.update('u1', { name: ' ' })).rejects.toThrow(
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

    it('maps FK restriction errors to ConflictException', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      const fkError: any = new Error('FK fail');
      fkError.code = 'P2003';
      prisma.user.delete.mockRejectedValue(fkError);
      await expect(service.remove('u1')).rejects.toThrow(ConflictException);
    });
  });

  describe('unique-constraint races', () => {
    it('maps P2002 on create to ConflictException', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      const uniqueError: any = new Error('dup');
      uniqueError.code = 'P2002';
      uniqueError.meta = { target: ['email'] };
      prisma.user.create.mockRejectedValue(uniqueError);
      await expect(service.create(baseCreate)).rejects.toThrow(
        /email already exists/i,
      );
    });

    it('maps P2002 on update to ConflictException', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'a@b.com',
        username: 'old',
      });
      const uniqueError: any = new Error('dup');
      uniqueError.code = 'P2002';
      uniqueError.meta = { target: ['username'] };
      prisma.user.update.mockRejectedValue(uniqueError);
      await expect(
        service.update('u1', { username: 'taken' }),
      ).rejects.toThrow(ConflictException);
    });
  });
});
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { UnauthorizedException, ConflictException } from '@nestjs/common';
import { AuthService } from '../../src/auth/auth.service';
import { createPrismaMock } from '../helpers';
import * as bcrypt from 'bcryptjs';

describe('AuthService', () => {
  const prisma = createPrismaMock();
  const jwtService = { signAsync: vi.fn().mockResolvedValue('token-123') };
  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AuthService(prisma as any, jwtService as any);
  });

  describe('login', () => {
    const user = {
      id: 'u1',
      email: 'a@b.com',
      name: 'A',
      title: 'Engineer',
      role: 'AGENT',
      active: true,
      passwordHash: bcrypt.hashSync('secret', 4),
    };

    it('returns a token and user on valid credentials', async () => {
      prisma.user.findUnique.mockResolvedValue(user);
      const result = await service.login('a@b.com', 'secret');
      expect(result.accessToken).toBe('token-123');
      expect(result.user.email).toBe('a@b.com');
      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: 'u1',
        email: 'a@b.com',
        role: 'AGENT',
      });
    });

    it('throws when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.login('x@y.com', 'p')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws when user is inactive', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...user, active: false });
      await expect(service.login('a@b.com', 'secret')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws when password is wrong', async () => {
      prisma.user.findUnique.mockResolvedValue(user);
      await expect(service.login('a@b.com', 'wrong')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('register', () => {
    it('creates a user with hashed password', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'u2', ...data }),
      );
      const result = await service.register('new@b.com', 'New', 'pw');
      expect(result.email).toBe('new@b.com');
      expect(prisma.user.create).toHaveBeenCalledOnce();
      const created = prisma.user.create.mock.calls[0][0].data;
      expect(created.passwordHash).not.toBe('pw');
    });

    it('throws ConflictException on duplicate email', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      await expect(
        service.register('a@b.com', 'A', 'pw'),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('validateUserById', () => {
    it('returns the user when found and active', async () => {
      const user = { id: 'u1', active: true };
      prisma.user.findUnique.mockResolvedValue(user);
      await expect(service.validateUserById('u1')).resolves.toBe(user);
    });

    it('throws when not found', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.validateUserById('nope')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws when inactive', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', active: false });
      await expect(service.validateUserById('u1')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });
});
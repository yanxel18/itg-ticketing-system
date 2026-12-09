import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  HttpException,
} from '@nestjs/common';
import { AuthService, MAX_LOGIN_FAILURES } from '../../src/auth/auth.service';
import { createPrismaMock } from '../helpers';
import * as bcrypt from 'bcryptjs';

describe('AuthService', () => {
  const prisma = createPrismaMock();
  const jwtService = { signAsync: vi.fn().mockResolvedValue('token-123') };
  const permissionsService = {
    getEffectivePermissions: vi
      .fn()
      .mockResolvedValue(['ticket.read', 'routing.read']),
  };
  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AuthService(
      prisma as any,
      jwtService as any,
      permissionsService as any,
    );
  });

  describe('login', () => {
    const user = {
      id: 'u1',
      email: 'a@b.com',
      name: 'A',
      title: 'Engineer',
      role: 'AGENT',
      username: 'au0000001',
      base: 'CCTY',
      active: true,
      passwordHash: bcrypt.hashSync('secret', 4),
    };

    it('returns a token and user on valid credentials', async () => {
      prisma.user.findUnique.mockResolvedValue(user);
      const result = await service.login('au0000001', 'secret');
      expect(result.accessToken).toBe('token-123');
      expect(result.user.email).toBe('a@b.com');
      expect(result.user.username).toBe('au0000001');
      expect(result.user.base).toBe('CCTY');
      // The auth payload carries the server-computed effective permissions
      // so the frontend can gate on them without mirroring the role matrix.
      expect(result.user.permissions).toEqual(['ticket.read', 'routing.read']);
      expect(permissionsService.getEffectivePermissions).toHaveBeenCalledWith(
        'u1',
      );
      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: 'u1',
        email: 'a@b.com',
        role: 'AGENT',
      });
    });

    it('throws when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.login('nosuchuser', 'p')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws when user is inactive', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...user, active: false });
      await expect(service.login('au0000001', 'secret')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws when password is wrong', async () => {
      prisma.user.findUnique.mockResolvedValue(user);
      await expect(service.login('au0000001', 'wrong')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('blocks the IP after repeated failed logins', async () => {
      prisma.user.findUnique.mockResolvedValue(user);
      for (let i = 0; i < MAX_LOGIN_FAILURES; i++) {
        await expect(
          service.login('au0000001', 'wrong', '10.0.0.1'),
        ).rejects.toThrow(UnauthorizedException);
      }
      // Even correct credentials are rejected while blocked (HTTP 429).
      const err = await service
        .login('au0000001', 'secret', '10.0.0.1')
        .catch((e) => e);
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(429);
    });

    it('does not block other IPs when one IP is throttled', async () => {
      prisma.user.findUnique.mockResolvedValue(user);
      for (let i = 0; i < MAX_LOGIN_FAILURES; i++) {
        await service.login('au0000001', 'wrong', '10.0.0.2').catch(() => {});
      }
      await expect(
        service.login('au0000001', 'secret', '10.0.0.3'),
      ).resolves.toBeDefined();
    });

    it('resets the failure counter after a successful login', async () => {
      prisma.user.findUnique.mockResolvedValue(user);
      await service.login('au0000001', 'wrong', '10.0.0.4').catch(() => {});
      await service.login('au0000001', 'secret', '10.0.0.4');
      // One more failure must not immediately trigger a block.
      await expect(
        service.login('au0000001', 'wrong', '10.0.0.4'),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('register', () => {
    it('creates a user with hashed password', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'u2', ...data }),
      );
      const result = await service.register('new@b.com', 'New', 'password123');
      expect(result.email).toBe('new@b.com');
      expect(result.permissions).toEqual(['ticket.read', 'routing.read']);
      expect(prisma.user.create).toHaveBeenCalledOnce();
      const created = prisma.user.create.mock.calls[0][0].data;
      expect(created.passwordHash).not.toBe('password123');
    });

    it('normalizes email and trims the name', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'u3', ...data }),
      );
      await service.register('  New@B.com ', '  New User  ', 'password123');
      const created = prisma.user.create.mock.calls[0][0].data;
      expect(created.email).toBe('new@b.com');
      expect(created.name).toBe('New User');
    });

    it('rejects invalid email addresses', async () => {
      await expect(
        service.register('not-an-email', 'N', 'password123'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects short passwords', async () => {
      await expect(
        service.register('new@b.com', 'New', 'pw'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects empty names', async () => {
      await expect(
        service.register('new@b.com', '   ', 'password123'),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws ConflictException on duplicate email', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      await expect(
        service.register('a@b.com', 'A', 'password123'),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('validateUserById', () => {
    it('returns the user with effective permissions when found and active', async () => {
      const user = { id: 'u1', active: true };
      prisma.user.findUnique.mockResolvedValue(user);
      await expect(service.validateUserById('u1')).resolves.toEqual({
        ...user,
        permissions: ['ticket.read', 'routing.read'],
      });
      expect(permissionsService.getEffectivePermissions).toHaveBeenCalledWith(
        'u1',
      );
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

  describe('changeMyPassword', () => {
    const user = {
      id: 'u1',
      email: 'a@b.com',
      active: true,
      passwordHash: bcrypt.hashSync('oldpass1', 4),
    };

    it('updates the hash when the current password matches', async () => {
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.user.update.mockResolvedValue({});
      await expect(
        service.changeMyPassword('u1', 'oldpass1', 'newpass1'),
      ).resolves.toBe(true);
      const data = prisma.user.update.mock.calls[0][0].data;
      expect(data.passwordHash).toBeDefined();
      expect(data.passwordHash).not.toBe(user.passwordHash);
    });

    it('rejects when the current password is wrong', async () => {
      prisma.user.findUnique.mockResolvedValue(user);
      await expect(
        service.changeMyPassword('u1', 'wrongpass', 'newpass1'),
      ).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('rejects short new passwords', async () => {
      prisma.user.findUnique.mockResolvedValue(user);
      await expect(
        service.changeMyPassword('u1', 'oldpass1', 'short'),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('throws when the user is missing or inactive', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(
        service.changeMyPassword('nope', 'oldpass1', 'newpass1'),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
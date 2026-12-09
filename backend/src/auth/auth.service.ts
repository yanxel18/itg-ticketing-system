import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { PermissionsService } from '../permissions/permissions.service';
import { LoginResult } from './auth.resolver';
import { assertStrongPassword } from '../users/users.service';
import { localizedBadRequest, localizedConflict, localizedException, localizedUnauthorized } from '../common/localized-errors';
import { parseInput, registerSchema } from '../common/schemas';

/** Bcrypt work factor (security audit v2 #5: raised from 10 to 12). */
export const BCRYPT_ROUNDS = 12;

/** Login brute-force protection (security audit v2 #5). */
export const MAX_LOGIN_FAILURES = 10;
export const LOGIN_BLOCK_MS = 15 * 60 * 1000;

interface LoginAttempts {
  failures: number;
  blockedUntil?: number;
}

@Injectable()
export class AuthService {
  /** In-memory failed-login tracker keyed by client IP. */
  private readonly loginAttempts = new Map<string, LoginAttempts>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly permissionsService: PermissionsService,
  ) {}

  async login(
    username: string,
    password: string,
    ip: string = 'unknown',
  ): Promise<LoginResult> {
    const attempts = this.loginAttempts.get(ip);
    if (attempts?.blockedUntil && attempts.blockedUntil > Date.now()) {
      const waitMin = Math.ceil((attempts.blockedUntil - Date.now()) / 60000);
      // Nest 12 dropped TooManyRequestsException; 429 via HttpException.
      localizedException('RATE_LIMITED', HttpStatus.TOO_MANY_REQUESTS, { minutes: waitMin });
    }

    const fail = (): never => {
      const rec = this.loginAttempts.get(ip) ?? { failures: 0 };
      rec.failures += 1;
      if (rec.failures >= MAX_LOGIN_FAILURES) {
        rec.blockedUntil = Date.now() + LOGIN_BLOCK_MS;
        rec.failures = 0;
      }
      this.loginAttempts.set(ip, rec);
      // Same message for unknown user / inactive / wrong password: no account enumeration.
      localizedUnauthorized('INVALID_CREDENTIALS');
    };

    // Users sign in with their GID-format username (same trim-only
    // normalization `createUser` applies via normalizeUsername).
    const clean = (username ?? '').trim();
    const user = clean
      ? await this.prisma.user.findUnique({ where: { username: clean } })
      : null;
    if (!user || !user.active) fail();
    const ok = await bcrypt.compare(password, user!.passwordHash);
    if (!ok) fail();

    this.loginAttempts.delete(ip);
    const payload = { sub: user!.id, email: user!.email, role: user!.role };
    const accessToken = await this.jwtService.signAsync(payload);
    return {
      accessToken,
      user: {
        id: user!.id,
        email: user!.email,
        name: user!.name,
        title: user!.title,
        role: user!.role,
        username: user!.username,
        base: user!.base,
        permissions: await this.permissionsService.getEffectivePermissions(
          user!.id,
        ),
      },
    };
  }

  async register(email: string, name: string, password: string) {
    // Runtime shape check (V4-5). The remap preserves this endpoint's
    // pre-zod response: a bad address has always been EMAIL_REQUIRED here,
    // while `createUser` answers EMAIL_INVALID for the same input.
    const { email: cleanEmail, name: cleanName } = parseInput(
      registerSchema,
      { email, name, password },
      { EMAIL_INVALID: 'EMAIL_REQUIRED' },
    );
    const existing = await this.prisma.user.findUnique({
      where: { email: cleanEmail },
    });
    if (existing) {
      localizedConflict('EMAIL_REGISTERED');
    }
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await this.prisma.user.create({
      data: { email: cleanEmail, name: cleanName, passwordHash },
    });
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      permissions: await this.permissionsService.getEffectivePermissions(
        user.id,
      ),
    };
  }

  async validateUserById(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || !user.active) {
      localizedUnauthorized('USER_NOT_FOUND_OR_INACTIVE');
    }
    return {
      ...user,
      permissions: await this.permissionsService.getEffectivePermissions(id),
    };
  }

  /**
   * v2 #11: self-service password change. Verifies the current password
   * before setting the new one (shared min-8 policy via assertStrongPassword).
   */
  async changeMyPassword(userId: string, currentPassword: string, newPassword: string) {
    assertStrongPassword(newPassword);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.active) {
      localizedUnauthorized('USER_NOT_FOUND_OR_INACTIVE');
    }
    const ok = await bcrypt.compare(currentPassword ?? '', user.passwordHash);
    if (!ok) {
      localizedUnauthorized('PASSWORD_INCORRECT');
    }
    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
    return true;
  }
}
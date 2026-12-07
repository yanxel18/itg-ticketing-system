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
import { LoginResult } from './auth.resolver';
import { assertStrongPassword } from '../users/users.service';

/** Bcrypt work factor (security audit v2 #5: raised from 10 to 12). */
export const BCRYPT_ROUNDS = 12;

/** Login brute-force protection (security audit v2 #5). */
export const MAX_LOGIN_FAILURES = 10;
export const LOGIN_BLOCK_MS = 15 * 60 * 1000;

interface LoginAttempts {
  failures: number;
  blockedUntil?: number;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class AuthService {
  /** In-memory failed-login tracker keyed by client IP. */
  private readonly loginAttempts = new Map<string, LoginAttempts>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(
    email: string,
    password: string,
    ip: string = 'unknown',
  ): Promise<LoginResult> {
    const attempts = this.loginAttempts.get(ip);
    if (attempts?.blockedUntil && attempts.blockedUntil > Date.now()) {
      const waitMin = Math.ceil((attempts.blockedUntil - Date.now()) / 60000);
      // Nest 12 dropped TooManyRequestsException; 429 via HttpException.
      throw new HttpException(
        `Too many failed login attempts. Try again in ${waitMin} minute(s).`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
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
      throw new UnauthorizedException('Invalid credentials');
    };

    const user = await this.prisma.user.findUnique({ where: { email } });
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
      },
    };
  }

  async register(email: string, name: string, password: string) {
    const cleanEmail = (email ?? '').trim().toLowerCase();
    const cleanName = (name ?? '').trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      throw new BadRequestException('A valid email address is required');
    }
    if (cleanName.length < 1 || cleanName.length > 100) {
      throw new BadRequestException('Name must be 1-100 characters');
    }
    if ((password ?? '').length < 8) {
      throw new BadRequestException('Password must be at least 8 characters');
    }
    const existing = await this.prisma.user.findUnique({
      where: { email: cleanEmail },
    });
    if (existing) {
      throw new ConflictException('Email already registered');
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
    };
  }

  async validateUserById(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || !user.active) {
      throw new UnauthorizedException('User not found or inactive');
    }
    return user;
  }

  /**
   * v2 #11: self-service password change. Verifies the current password
   * before setting the new one (shared min-8 policy via assertStrongPassword).
   */
  async changeMyPassword(userId: string, currentPassword: string, newPassword: string) {
    assertStrongPassword(newPassword);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.active) {
      throw new UnauthorizedException('User not found or inactive');
    }
    const ok = await bcrypt.compare(currentPassword ?? '', user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
    return true;
  }
}
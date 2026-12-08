import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { localizedUnauthorized } from '../../common/localized-errors';

export interface AuthedUser {
  sub: string;
  email: string;
  role: string;
}

/**
 * Works for both HTTP and GraphQL (Apollo) contexts: extracts the Bearer
 * token, verifies it, and attaches `req.user` for downstream guards.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const token = this.extractToken(context);
    if (!token) {
      localizedUnauthorized('AUTH_REQUIRED');
    }
    try {
      const payload = await this.jwtService.verifyAsync<AuthedUser>(token);
      this.attachUser(context, payload);
      return true;
    } catch {
      localizedUnauthorized('TOKEN_INVALID');
    }
  }

  private extractToken(context: ExecutionContext): string | undefined {
    if (context.getType() === 'http') {
      const req = context.switchToHttp().getRequest();
      const header: string | undefined = req.headers?.authorization;
      if (header?.startsWith('Bearer ')) return header.slice(7);
      return undefined;
    }
    // GraphQL: context is passed as an argument object { req }
    for (const arg of context.getArgs()) {
      if (arg && typeof arg === 'object' && 'req' in (arg as any)) {
        const header: string | undefined = (arg as any).req?.headers
          ?.authorization;
        if (header?.startsWith('Bearer ')) return header.slice(7);
      }
    }
    return undefined;
  }

  private attachUser(context: ExecutionContext, user: AuthedUser) {
    if (context.getType() === 'http') {
      context.switchToHttp().getRequest().user = user;
    } else {
      for (const arg of context.getArgs()) {
        if (arg && typeof arg === 'object' && 'req' in (arg as any)) {
          (arg as any).req.user = user;
        }
      }
    }
  }
}
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/require-permissions.decorator';
import { PermissionsService } from '../permissions.service';
import { localizedForbidden } from '../../common/localized-errors';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissionsService: PermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) {
      return true; // authentication-only endpoint
    }
    const user = this.getUser(context);
    if (!user) {
      localizedForbidden('NOT_AUTHENTICATED');
    }
    // JWT payloads use `sub`; keep `id` as a fallback for other transports.
    const userId = user.sub ?? user.id;
    const granted = await this.permissionsService.getEffectivePermissions(userId);
    const missing = required.filter((p) => !granted.includes(p));
    if (missing.length > 0) {
      localizedForbidden('MISSING_PERMISSIONS', { permissions: missing.join(', ') });
    }
    return true;
  }

  private getUser(context: ExecutionContext): any {
    if (context.getType() === 'http') {
      return context.switchToHttp().getRequest().user;
    }
    // GraphQL (and other transports): context comes from GraphQLModule context fn
    const args = context.getArgs();
    for (const arg of args) {
      if (arg && typeof arg === 'object' && 'req' in (arg as any)) {
        return (arg as any).req?.user;
      }
    }
    return undefined;
  }
}
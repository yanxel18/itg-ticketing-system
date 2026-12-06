import { SetMetadata } from '@nestjs/common';
import { PermissionKey } from '../permission-keys';

export const PERMISSIONS_KEY = 'required_permissions';

/**
 * Requires ALL listed permissions. If omitted, the resolver only needs
 * authentication (any active user).
 */
export const RequirePermissions = (...permissions: PermissionKey[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
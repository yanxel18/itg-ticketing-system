import { ObjectType, Field } from '@nestjs/graphql';
import { Args, Query, Mutation, Resolver } from '@nestjs/graphql';
import { PermissionsService } from './permissions.service';
import { RequirePermissions } from './decorators/require-permissions.decorator';
import { PERMISSIONS } from './permission-keys';

@ObjectType()
export class PermissionInfo {
  @Field()
  key: string;
}

/** v2 #16: one user's row in the Settings → Permissions overview. */
@ObjectType()
export class UserGrantInfo {
  @Field()
  id: string;
  @Field()
  name: string;
  @Field()
  email: string;
  @Field()
  role: string;
  @Field()
  active: boolean;
  @Field(() => [String])
  grants: string[];
}

/** v2 #16: baseline grants per role (keys grouped by role). */
@ObjectType()
export class RoleGrantEntry {
  @Field()
  role: string;
  @Field(() => [String])
  keys: string[];
}

@Resolver()
export class PermissionsResolver {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Query(() => [PermissionInfo], { name: 'permissions' })
  @RequirePermissions(PERMISSIONS.PERMISSION_MANAGE)
  async permissions() {
    const rows = await this.permissionsService.listPermissions();
    return rows.map((r) => ({ key: r.key }));
  }

  @Query(() => [RoleGrantEntry], { name: 'roleGrants' })
  @RequirePermissions(PERMISSIONS.PERMISSION_MANAGE)
  async roleGrants() {
    const map = await this.permissionsService.listRoleGrants();
    return Object.entries(map).map(([role, keys]) => ({ role, keys }));
  }

  @Query(() => [UserGrantInfo], { name: 'userGrantOverview' })
  @RequirePermissions(PERMISSIONS.PERMISSION_MANAGE)
  async userGrantOverview() {
    return this.permissionsService.listUserGrantOverview();
  }

  @Query(() => [PermissionInfo], { name: 'userGrants' })
  @RequirePermissions(PERMISSIONS.PERMISSION_MANAGE)
  async userGrants(@Args('userId') userId: string) {
    const keys = await this.permissionsService.listUserGrants(userId);
    return keys.map((key) => ({ key }));
  }

  @Mutation(() => Boolean, { name: 'grantPermission' })
  @RequirePermissions(PERMISSIONS.PERMISSION_MANAGE)
  async grantPermission(
    @Args('userId') userId: string,
    @Args('permissionKey') permissionKey: string,
  ) {
    await this.permissionsService.grant(userId, permissionKey);
    return true;
  }

  @Mutation(() => Boolean, { name: 'revokePermission' })
  @RequirePermissions(PERMISSIONS.PERMISSION_MANAGE)
  async revokePermission(
    @Args('userId') userId: string,
    @Args('permissionKey') permissionKey: string,
  ) {
    const res = await this.permissionsService.revoke(userId, permissionKey);
    return res.revoked;
  }
}
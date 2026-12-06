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

@Resolver()
export class PermissionsResolver {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Query(() => [PermissionInfo], { name: 'permissions' })
  @RequirePermissions(PERMISSIONS.PERMISSION_MANAGE)
  async permissions() {
    const rows = await this.permissionsService.listPermissions();
    return rows.map((r) => ({ key: r.key }));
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
import { Args, Mutation, Query, Resolver, ID } from '@nestjs/graphql';
import { GqlUserAccount, GqlUserRole } from './users.types';
import { UsersService } from './users.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';

@Resolver(() => GqlUserAccount)
export class UsersResolver {
  constructor(private readonly usersService: UsersService) {}

  @Query(() => [GqlUserAccount], { name: 'users' })
  @RequirePermissions(PERMISSIONS.USER_MANAGE)
  async users() {
    return this.usersService.findAll();
  }

  @Query(() => [GqlUserAccount], { name: 'agents' })
  @RequirePermissions(PERMISSIONS.TICKET_READ)
  async agents() {
    return this.usersService.findAgents();
  }

  @Mutation(() => GqlUserAccount, { name: 'createUser' })
  @RequirePermissions(PERMISSIONS.USER_MANAGE)
  async createUser(
    @Args('email', { type: () => String }) email: string,
    @Args('name', { type: () => String }) name: string,
    @Args('password', { type: () => String }) password: string,
    @Args('role', { type: () => GqlUserRole, defaultValue: GqlUserRole.REQUESTER }) role: GqlUserRole,
    @Args('title', { type: () => String, nullable: true }) title?: string,
  ) {
    return this.usersService.create(email, name, password, role, title);
  }

  @Mutation(() => GqlUserAccount, { name: 'updateUser' })
  @RequirePermissions(PERMISSIONS.USER_MANAGE)
  async updateUser(
    @Args('id', { type: () => ID }) id: string,
    @Args('name', { type: () => String, nullable: true }) name?: string,
    @Args('role', { type: () => GqlUserRole, nullable: true }) role?: GqlUserRole,
    @Args('active', { type: () => Boolean, nullable: true }) active?: boolean,
    @Args('title', { type: () => String, nullable: true }) title?: string,
    @Args('password', { type: () => String, nullable: true }) password?: string,
  ) {
    const data = Object.fromEntries(
      Object.entries({ name, role, active, title, password }).filter(([, v]) => v !== undefined),
    );
    return this.usersService.update(id, data);
  }

  @Mutation(() => Boolean, { name: 'deleteUser' })
  @RequirePermissions(PERMISSIONS.USER_MANAGE)
  async deleteUser(@Args('id', { type: () => ID }) id: string) {
    return this.usersService.remove(id);
  }
}
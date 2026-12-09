import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { InputType, Field } from '@nestjs/graphql';
import { IsOptional, IsString, IsBoolean, IsIn, MinLength, MaxLength, IsEmail } from 'class-validator';
import { GqlUserAccount, GqlUserRole, GqlUserBase } from './users.types';
import { UsersService } from './users.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';
import { ROLES, USER_BASES } from '../common/schemas';

@InputType()
export class CreateUserInput {
  @Field()
  @IsEmail()
  email!: string;

  // Required, unlike the update input: sign-in is by username, so an account
  // created without one could never authenticate.
  @Field()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  username!: string;

  @Field()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  title?: string;

  @Field(() => GqlUserBase, { nullable: true })
  @IsOptional()
  @IsIn(USER_BASES as unknown as string[])
  base?: GqlUserBase;

  @Field(() => GqlUserRole, { nullable: true })
  @IsOptional()
  @IsIn(ROLES as unknown as string[])
  role?: GqlUserRole;

  @Field()
  @IsString()
  @MinLength(8)
  password!: string;
}

@InputType()
export class UpdateUserInput {
  // NOTE: whitelist ValidationPipe strips properties lacking validator
  // metadata (same pitfall as v2 #7), so `id` needs an explicit decorator.
  @Field(() => String)
  @IsString()
  @MinLength(1)
  id!: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsEmail()
  email?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  username?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  title?: string;

  @Field(() => GqlUserBase, { nullable: true })
  @IsOptional()
  @IsIn(USER_BASES as unknown as string[])
  base?: GqlUserBase;

  @Field(() => GqlUserRole, { nullable: true })
  @IsOptional()
  @IsIn(ROLES as unknown as string[])
  role?: GqlUserRole;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;
}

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
  async createUser(@Args('input') input: CreateUserInput) {
    return this.usersService.create(input);
  }

  @Mutation(() => GqlUserAccount, { name: 'updateUser' })
  @RequirePermissions(PERMISSIONS.USER_MANAGE)
  async updateUser(@Args('input') input: UpdateUserInput) {
    const { id, ...rest } = input;
    return this.usersService.update(id, rest);
  }

  @Mutation(() => Boolean, { name: 'deleteUser' })
  @RequirePermissions(PERMISSIONS.USER_MANAGE)
  async deleteUser(@Args('id', { type: () => String }) id: string) {
    return this.usersService.remove(id);
  }
}
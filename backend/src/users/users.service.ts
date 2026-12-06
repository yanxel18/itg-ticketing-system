import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';

export enum GqlUserRole {
  ADMIN = 'ADMIN',
  AGENT = 'AGENT',
  REQUESTER = 'REQUESTER',
}
registerEnumType(GqlUserRole, { name: 'UserRole' });

@ObjectType()
export class GqlUserAccount {
  @Field(() => ID)
  id: string;
  @Field()
  email: string;
  @Field()
  name: string;
  @Field({ nullable: true })
  title?: string | null;
  @Field(() => GqlUserRole)
  role: GqlUserRole;
  @Field()
  active: boolean;
  @Field()
  createdAt: Date;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.user.findMany({ orderBy: { name: 'asc' } });
  }

  findAgents() {
    return this.prisma.user.findMany({
      where: { role: { in: ['ADMIN', 'AGENT'] }, active: true },
      orderBy: { name: 'asc' },
    });
  }

  async create(email: string, name: string, password: string, role: string, title?: string) {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email already registered');
    const passwordHash = await bcrypt.hash(password, 10);
    return this.prisma.user.create({
      data: { email, name, passwordHash, role: role as any, title },
    });
  }

  async update(id: string, data: { name?: string; role?: string; active?: boolean; title?: string; password?: string }) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`User ${id} not found`);
    const payload: any = { ...data };
    if (data.password) {
      payload.passwordHash = await bcrypt.hash(data.password, 10);
      delete payload.password;
    }
    return this.prisma.user.update({ where: { id }, data: payload });
  }

  async remove(id: string) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`User ${id} not found`);
    await this.prisma.user.delete({ where: { id } });
    return true;
  }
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
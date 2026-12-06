import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';
import { Module } from '@nestjs/common';

@ObjectType()
export class GqlMacro {
  @Field(() => ID)
  id: string;
  @Field()
  name: string;
  @Field()
  shortcut: string;
  @Field()
  body: string;
  @Field()
  createdAt: Date;
  @Field()
  updatedAt: Date;
}

@Injectable()
export class MacrosService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.macro.findMany({ orderBy: { shortcut: 'asc' } });
  }

  async create(name: string, shortcut: string, body: string) {
    const existing = await this.prisma.macro.findUnique({ where: { shortcut } });
    if (existing) throw new ConflictException(`Shortcut ${shortcut} already exists`);
    return this.prisma.macro.create({ data: { name, shortcut, body } });
  }

  async update(id: string, data: { name?: string; shortcut?: string; body?: string }) {
    const existing = await this.prisma.macro.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Macro ${id} not found`);
    return this.prisma.macro.update({ where: { id }, data });
  }

  async remove(id: string) {
    const existing = await this.prisma.macro.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Macro ${id} not found`);
    await this.prisma.macro.delete({ where: { id } });
    return true;
  }
}

@Resolver(() => GqlMacro)
export class MacrosResolver {
  constructor(private readonly macrosService: MacrosService) {}

  @Query(() => [GqlMacro], { name: 'macros' })
  @RequirePermissions(PERMISSIONS.MACRO_READ)
  async macros() {
    return this.macrosService.findAll();
  }

  @Mutation(() => GqlMacro, { name: 'createMacro' })
  @RequirePermissions(PERMISSIONS.MACRO_MANAGE)
  async createMacro(
    @Args('name', { type: () => String }) name: string,
    @Args('shortcut', { type: () => String }) shortcut: string,
    @Args('body', { type: () => String }) body: string,
  ) {
    return this.macrosService.create(name, shortcut, body);
  }

  @Mutation(() => GqlMacro, { name: 'updateMacro' })
  @RequirePermissions(PERMISSIONS.MACRO_MANAGE)
  async updateMacro(
    @Args('id', { type: () => ID }) id: string,
    @Args('name', { type: () => String, nullable: true }) name?: string,
    @Args('shortcut', { type: () => String, nullable: true }) shortcut?: string,
    @Args('body', { type: () => String, nullable: true }) body?: string,
  ) {
    const data = Object.fromEntries(
      Object.entries({ name, shortcut, body }).filter(([, v]) => v !== undefined),
    );
    return this.macrosService.update(id, data);
  }

  @Mutation(() => Boolean, { name: 'deleteMacro' })
  @RequirePermissions(PERMISSIONS.MACRO_MANAGE)
  async deleteMacro(@Args('id', { type: () => ID }) id: string) {
    return this.macrosService.remove(id);
  }
}

@Module({
  providers: [MacrosService, MacrosResolver],
  exports: [MacrosService],
})
export class MacrosModule {}
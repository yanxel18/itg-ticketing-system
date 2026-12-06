import { Args, Mutation, Query, Resolver, ID } from '@nestjs/graphql';
import { GqlMacro } from './macros.types';
import { MacrosService } from './macros.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';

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
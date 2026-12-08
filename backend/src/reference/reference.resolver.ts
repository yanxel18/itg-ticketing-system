import { Args, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { GqlReferenceKind, GqlReferenceValue } from './reference.types';
import { ReferenceService } from './reference.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';

@Resolver(() => GqlReferenceValue)
export class ReferenceResolver {
  constructor(private readonly referenceService: ReferenceService) {}

  @Query(() => [GqlReferenceValue], { name: 'referenceValues' })
  @RequirePermissions(PERMISSIONS.REFERENCE_READ)
  async referenceValues(@Args('kind', { type: () => GqlReferenceKind, nullable: true }) kind?: GqlReferenceKind) {
    return this.referenceService.findAll(kind);
  }

  @Mutation(() => GqlReferenceValue, { name: 'createReferenceValue' })
  @RequirePermissions(PERMISSIONS.REFERENCE_MANAGE)
  async createReferenceValue(
    @Args('kind', { type: () => GqlReferenceKind }) kind: GqlReferenceKind,
    @Args('key', { type: () => String }) key: string,
    @Args('label', { type: () => String, nullable: true }) label?: string,
    @Args('sortOrder', { type: () => Int, nullable: true }) sortOrder?: number,
  ) {
    return this.referenceService.create({ kind, key, label, sortOrder });
  }

  @Mutation(() => GqlReferenceValue, { name: 'updateReferenceValue' })
  @RequirePermissions(PERMISSIONS.REFERENCE_MANAGE)
  async updateReferenceValue(
    @Args('id', { type: () => ID }) id: string,
    @Args('label', { type: () => String, nullable: true }) label?: string,
    @Args('sortOrder', { type: () => Int, nullable: true }) sortOrder?: number,
    @Args('active', { type: () => Boolean, nullable: true }) active?: boolean,
  ) {
    return this.referenceService.update(id, { label, sortOrder, active });
  }

  @Mutation(() => GqlReferenceValue, { name: 'archiveReferenceValue' })
  @RequirePermissions(PERMISSIONS.REFERENCE_MANAGE)
  async archiveReferenceValue(@Args('id', { type: () => ID }) id: string) {
    return this.referenceService.archive(id);
  }

  @Mutation(() => GqlReferenceValue, { name: 'restoreReferenceValue' })
  @RequirePermissions(PERMISSIONS.REFERENCE_MANAGE)
  async restoreReferenceValue(@Args('id', { type: () => ID }) id: string) {
    return this.referenceService.restore(id);
  }
}
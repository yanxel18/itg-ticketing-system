import { ServiceUnavailableException } from '@nestjs/common';
import { Args, Context, Int, Query, Resolver } from '@nestjs/graphql';
import { GqlSearchHit } from './search.types';
import { SearchService } from './search.service';
import { allowedSearchTypes } from './search-permissions';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';
import { PermissionsService } from '../permissions/permissions.service';

@Resolver()
export class SearchResolver {
  constructor(
    private readonly search: SearchService,
    private readonly permissions: PermissionsService,
  ) {}

  /**
   * Full-text search across indexed doc types via Elasticsearch, **scoped to
   * the caller's effective permissions** (V5-17): the query itself only
   * requires `ticket.read`, but each returned document type is gated by its
   * own permission (see search-permissions.ts), so a requester's search
   * cannot surface user or audit records.
   *
   * Unavailable ES throws `ServiceUnavailableException` rather than returning
   * []: [] is also the honest "no matches" answer and the two must not be
   * confused. Clients treat the error as "fall back to DB `contains`
   * filtering" (`apiSearch` maps any GraphQL error to null). The message is
   * an internal degraded-state signal — no UI ever renders it.
   */
  @Query(() => [GqlSearchHit], { name: 'search' })
  @RequirePermissions(PERMISSIONS.TICKET_READ)
  async searchAll(
    @Args('query') query: string,
    @Args('size', { type: () => Int, nullable: true }) size?: number,
    @Context('req') req?: any,
  ): Promise<GqlSearchHit[]> {
    const trimmed = (query ?? '').trim();
    if (!trimmed) return [];
    // Same identity extraction as PermissionsGuard: JWT payloads use `sub`.
    // Fail closed — no resolvable user means no document types at all.
    const userId: string | undefined = req?.user?.sub ?? req?.user?.id;
    const granted = userId
      ? await this.permissions.getEffectivePermissions(userId)
      : [];
    const allowed = allowedSearchTypes(granted);
    // A caller who may see no types gets [] without probing ES: there is
    // nothing to fall back to for them either way.
    if (allowed.length === 0) {
      return this.search.search(trimmed, size ?? 20, allowed);
    }
    if (!(await this.search.isAvailable())) {
      throw new ServiceUnavailableException('Search is unavailable');
    }
    return this.search.search(trimmed, size ?? 20, allowed);
  }
}
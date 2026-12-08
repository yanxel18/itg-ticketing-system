import { Args, Context, Int, Query, Resolver } from '@nestjs/graphql';
import { GqlSearchHit } from './search.types';
import { SearchService } from './search.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';

@Resolver()
export class SearchResolver {
  constructor(private readonly search: SearchService) {}

  /**
   * Full-text search across tickets/users/macros/audit logs via Elasticsearch.
   * Returns [] when ES is unavailable (callers fall back to DB search).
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
    void req; // auth handled by the global guard + permission decorator
    return this.search.search(trimmed, size ?? 20);
  }
}
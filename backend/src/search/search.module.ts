import { Global, Module } from '@nestjs/common';
import { SearchService } from './search.service';
import { SearchResolver } from './search.resolver';
import { SearchIndexerService, SearchIndexerResolver } from './search-indexer.service';
import { PrismaModule } from '../prisma/prisma.module';
import { PermissionsModule } from '../permissions/permissions.module';

/**
 * Global so TicketsService can inject SearchService for on-write indexing
 * without importing the module in every feature module.
 * PermissionsModule is imported so SearchResolver can scope hits to the
 * caller's effective permissions (V5-17).
 */
@Global()
@Module({
  imports: [PrismaModule, PermissionsModule],
  providers: [SearchService, SearchIndexerService, SearchResolver, SearchIndexerResolver],
  exports: [SearchService, SearchIndexerService],
})
export class SearchModule {}
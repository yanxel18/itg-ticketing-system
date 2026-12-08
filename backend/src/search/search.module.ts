import { Global, Module } from '@nestjs/common';
import { SearchService } from './search.service';
import { SearchResolver } from './search.resolver';
import { SearchIndexerService, SearchIndexerResolver } from './search-indexer.service';
import { PrismaModule } from '../prisma/prisma.module';

/**
 * Global so TicketsService can inject SearchService for on-write indexing
 * without importing the module in every feature module.
 */
@Global()
@Module({
  imports: [PrismaModule],
  providers: [SearchService, SearchIndexerService, SearchResolver, SearchIndexerResolver],
  exports: [SearchService, SearchIndexerService],
})
export class SearchModule {}
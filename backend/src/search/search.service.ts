import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from '@elastic/elasticsearch';
import { SearchDocType } from './search-permissions';

/**
 * Elasticsearch integration (TODO_V3 #V3-5).
 *
 * Design decisions (recorded with the user):
 * - Elasticsearch runs locally as a standalone process/container; host is
 *   env-driven (`ELASTICSEARCH_NODE`, default http://localhost:9200).
 * - Indexing is best-effort: a failing ES never breaks the write path.
 * - Queries degrade gracefully: when ES is unreachable or empty, callers
 *   fall back to the Postgres `contains` filter (TicketsService.buildWhere).
 */

export const SEARCH_INDEX = 'ticketing_search_v1';

export interface SearchDoc {
  id: string;
  /**
   * Gated per type by `SEARCH_TYPE_PERMISSIONS` (V5-17). The union used to
   * include a vestigial 'comment' type that no loader ever emitted; stale
   * comment docs in old indexes are filtered out because the gate is an
   * allow-list.
   */
  type: SearchDocType;
  ticketId?: string;
  title: string;
  body: string;
  tags: string[];
  /** ticketNumber (tickets) / shortcut (macros) — exact-ish identifiers */
  ref: string;
  status?: string;
  priority?: string;
  category?: string;
  requesterName?: string;
  assigneeName?: string;
  team?: string;
  /** Absent for doc types whose table has no createdAt (routing rules). */
  createdAt?: string;
}

export interface SearchHit {
  id: string;
  type: string;
  ticketId?: string;
  title: string;
  snippet: string;
  ref: string;
  status?: string;
  priority?: string;
  category?: string;
  requesterName?: string;
  assigneeName?: string;
  score: number;
}

@Injectable()
export class SearchService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SearchService.name);
  private client: Client | null = null;
  private readonly node: string;
  private readonly enabled: boolean;
  /** Cached availability so hot paths skip ES calls quickly while it is down. */
  private available: boolean | null = null;
  private lastProbeAt = 0;

  constructor(private readonly config: ConfigService) {
    // Empty counts as unset: compose interpolates ${ELASTICSEARCH_NODE:-} to
    // "" when undefined, and "" reaches the client constructor as an invalid
    // URL — silently disabling ES even when the operator enabled it.
    const node = this.config.get<string>('ELASTICSEARCH_NODE')?.trim();
    this.node = node ? node : 'http://localhost:9200';
    this.enabled = this.config.get<string>('ELASTICSEARCH_ENABLED') !== 'false';
  }

  async onModuleInit() {
    if (!this.enabled) {
      this.logger.log('Elasticsearch disabled via config');
      return;
    }
    try {
      this.client = new Client({ node: this.node });
      const ok = await this.ping();
      if (ok) {
        await this.ensureIndex();
        this.logger.log(`Elasticsearch connected at ${this.node} (index ${SEARCH_INDEX})`);
      } else {
        this.logger.warn(`Elasticsearch not reachable at ${this.node}; search will use DB fallback`);
      }
    } catch (err) {
      this.logger.warn(`Elasticsearch init failed: ${err instanceof Error ? err.message : err}`);
      this.client = null;
    }
  }

  async onModuleDestroy() {
    if (this.client) await this.client.close().catch(() => undefined);
  }

  /**
   * True when ES is enabled and answered a ping recently (probed at most
   * every 15s). Public so the resolver can distinguish "search is
   * unavailable" from "search returned no matches" before querying (V5-17).
   */
  async isAvailable(): Promise<boolean> {
    return this.ping();
  }

  /** True when ES answered a ping recently (probed at most every 15s). */
  private async ping(): Promise<boolean> {
    if (!this.enabled || !this.client) return false;
    const now = Date.now();
    if (this.available !== null && now - this.lastProbeAt < 15_000) {
      return this.available;
    }
    this.lastProbeAt = now;
    try {
      this.available = await this.client.ping();
    } catch {
      this.available = false;
    }
    return this.available;
  }

  private async ensureIndex() {
    if (!this.client) return;
    const exists = await this.client.indices.exists({ index: SEARCH_INDEX });
    if (exists) return;
    await this.client.indices.create({
      index: SEARCH_INDEX,
      mappings: {
        properties: {
          id: { type: 'keyword' },
          type: { type: 'keyword' },
          ticketId: { type: 'keyword' },
          title: { type: 'text' },
          body: { type: 'text' },
          ref: { type: 'keyword' },
          tags: { type: 'keyword' },
          status: { type: 'keyword' },
          priority: { type: 'keyword' },
          category: { type: 'keyword' },
          requesterName: { type: 'text' },
          assigneeName: { type: 'text' },
          team: { type: 'text' },
          createdAt: { type: 'date' },
        },
      },
    });
  }

  /** Best-effort upsert of one document; never throws. */
  async indexDoc(doc: SearchDoc): Promise<void> {
    if (!(await this.ping()) || !this.client) return;
    try {
      await this.client.index({ index: SEARCH_INDEX, id: `${doc.type}:${doc.id}`, document: doc, refresh: false });
    } catch (err) {
      this.logger.warn(`ES index failed for ${doc.type}:${doc.id}: ${err instanceof Error ? err.message : err}`);
    }
  }

  /** Best-effort delete; never throws. */
  async unindex(type: string, id: string): Promise<void> {
    if (!(await this.ping()) || !this.client) return;
    try {
      await this.client.delete({ index: SEARCH_INDEX, id: `${type}:${id}`, refresh: false });
    } catch (err) {
      // 404 is fine (doc was never indexed)
      if ((err as { statusCode?: number })?.statusCode !== 404) {
        this.logger.warn(`ES delete failed for ${type}:${id}: ${err instanceof Error ? err.message : err}`);
      }
    }
  }

  /**
   * Full-text search restricted to `allowedTypes` (V5-17). The allow-list is
   * a required parameter so no caller can accidentally query unscoped: the
   * resolver derives it from the caller's effective permissions. Filtering
   * happens inside Elasticsearch (a `terms` filter on the `type` keyword) so
   * `size` still means "top N hits the caller may see", not "top N then drop".
   * Returns [] when ES is unavailable or the caller may see no types at all.
   */
  async search(query: string, size: number, allowedTypes: readonly SearchDocType[]): Promise<SearchHit[]> {
    if (allowedTypes.length === 0) return [];
    if (!(await this.ping()) || !this.client) return [];
    try {
      const res = await this.client.search({
        index: SEARCH_INDEX,
        size,
        query: {
          bool: {
            must: [
              {
                multi_match: {
                  query,
                  fields: ['title^3', 'body', 'tags^2', 'ref^2', 'requesterName', 'assigneeName', 'team'],
                  fuzziness: 'AUTO',
                },
              },
            ],
            filter: [{ terms: { type: [...allowedTypes] } }],
          },
        },
        highlight: {
          fields: {
            title: {},
            body: { fragment_size: 160, number_of_fragments: 1 },
          },
        },
      });
      return (res.hits.hits ?? []).map((h) => {
        const src = (h._source ?? {}) as SearchDoc;
        const snippet = h.highlight?.body?.[0] ?? h.highlight?.title?.[0] ?? '';
        return {
          id: src.id,
          type: src.type,
          ticketId: src.ticketId,
          title: src.title,
          snippet: snippet.replace(/<\/?em>/g, ''),
          ref: src.ref ?? '',
          status: src.status,
          priority: src.priority,
          category: src.category,
          requesterName: src.requesterName,
          assigneeName: src.assigneeName,
          score: h._score ?? 0,
        };
      });
    } catch (err) {
      this.logger.warn(`ES search failed: ${err instanceof Error ? err.message : err}`);
      this.available = false;
      return [];
    }
  }

  /**
   * Rebuild the whole index from Postgres-backed loaders. Used by the
   * backfill mutation and the admin search panel.
   *
   * The index is dropped first so the rebuild is true: a bulk upsert only
   * writes the docs the loaders produced, and per-delete unindex hooks exist
   * for tickets alone — a user (or macro, routing rule, reference value)
   * deleted since the last rebuild would otherwise keep its doc forever, and
   * the results panel would offer hits that point at nothing (V5-17 made
   * every doc type clickable). The rebuild window is seconds and only ever
   * admin-triggered; searches inside it honestly report no matches.
   */
  async reindexAll(loaders: Array<() => Promise<SearchDoc[]>>): Promise<number> {
    if (!(await this.ping()) || !this.client) {
      throw new Error('Elasticsearch is not available');
    }
    const exists = await this.client.indices.exists({ index: SEARCH_INDEX });
    if (exists) {
      await this.client.indices.delete({ index: SEARCH_INDEX });
    }
    await this.ensureIndex();
    const all = await Promise.all(loaders.map((l) => l()));
    const docs = all.flat();
    if (docs.length > 0) {
      await this.client.bulk({
        refresh: true,
        operations: docs.flatMap((d) => [
          { index: { _index: SEARCH_INDEX, _id: `${d.type}:${d.id}` } },
          d,
        ]),
      });
    }
    this.logger.log(`Reindexed ${docs.length} documents into ${SEARCH_INDEX}`);
    return docs.length;
  }
}
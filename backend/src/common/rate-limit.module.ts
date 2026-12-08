import { Module } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { GraphqlThrottlerGuard } from './graphql-throttler.guard';
import { SKIP_RATE_LIMIT_KEY } from './skip-rate-limit.decorator';

/**
 * Rate limiting configuration (TODO_V4 #V4-3).
 *
 * Before this, the only throttle was an in-memory per-IP block on failed
 * logins inside `AuthService`. That did not survive a restart and covered
 * nothing else — GraphQL mutations, search, reindex and bulk reads were
 * unbounded.
 *
 * One named throttler ("default") is applied globally. Per-route overrides are
 * done with `@Throttle()` on the resolver method, so the tiers live next to
 * the code they protect rather than in a distant table.
 *
 * Limits are deliberately generous: this is an internal service-desk tool used
 * by authenticated staff, and a limit that fires during normal use is worse
 * than no limit at all. The auth endpoints get the tight limits because they
 * are the brute-force target; everything else just needs a runaway-client cap.
 */

/** Requests per minute for ordinary GraphQL queries and REST reads. */
export const DEFAULT_LIMIT = Number(process.env.RATE_LIMIT_DEFAULT ?? 600);
/** Window for the default throttler, in milliseconds. */
export const DEFAULT_TTL = Number(process.env.RATE_LIMIT_TTL_MS ?? 60_000);
/**
 * Requests per minute for the expensive write paths.
 *
 * Applied per-resolver with `@Throttle()` to the one mutation that genuinely
 * needs it — `reindexSearch`, which scans every table and pushes to
 * Elasticsearch, so repeated clicks stack concurrent rebuilds. Ordinary
 * mutations stay on the default limit: capping each one individually would be
 * a large diff for no real protection, and the global default already bounds
 * a runaway client.
 */
export const MUTATION_LIMIT = Number(process.env.RATE_LIMIT_MUTATION ?? 240);
/** Requests per minute for credential endpoints (login/register). */
export const AUTH_LIMIT = Number(process.env.RATE_LIMIT_AUTH ?? 10);

@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: 'default',
          ttl: DEFAULT_TTL,
          limit: DEFAULT_LIMIT,
        },
      ],
      // Opt-out is explicit via @SkipRateLimit() rather than inferred from a
      // handler name.
      skipIf: () => false,
      // @nestjs/apollo does not expose the Express response to GraphQL
      // contexts, so the stock X-RateLimit-* header stamping would throw on
      // every request (see graphql-throttler.guard.ts). The limit is still
      // enforced; only the informational headers are given up.
      setHeaders: false,
    }),
  ],
  providers: [
    Reflector,
    // Replaces the stock HTTP-only guard with one that also understands
    // GraphQL execution contexts.
    { provide: APP_GUARD, useClass: GraphqlThrottlerGuard },
  ],
})
export class RateLimitModule {}

export { SKIP_RATE_LIMIT_KEY };
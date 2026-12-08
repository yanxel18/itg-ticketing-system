import { ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { ThrottlerGuard, ThrottlerLimitDetail } from '@nestjs/throttler';
import { formatMessage, resolveLocale } from './api-messages';
import { SKIP_RATE_LIMIT_KEY } from './skip-rate-limit.decorator';

/**
 * Rate limiting (TODO_V4 #V4-3).
 *
 * The stock `ThrottlerGuard` is HTTP-only: it reaches for
 * `context.switchToHttp()`, which throws for a GraphQL execution context.
 * Since almost all of this API's traffic is GraphQL over a single POST, a
 * guard that only covered HTTP would protect nothing that matters.
 *
 * Three things about this API force the overrides below:
 *
 *  1. **`req` must come from the Apollo context.** `getRequestResponse()`
 *     defaults to `context.switchToHttp().getRequest()`, which is empty for a
 *     GraphQL execution, so the tracker would key every client to the same
 *     placeholder and the limit would effectively be global.
 *  2. **There is no `res` to write to.** `@nestjs/apollo` builds the context
 *     with `wrapContextResolver()`, which copies *only* `req`
 *     (`{ req: contextOrRequest.req ?? contextOrRequest }`). The Express
 *     response never reaches a resolver or a guard. The base
 *     `setResponseHeader(res, ...)` therefore dereferences `undefined` and
 *     *every* request fails inside the guard — so `setHeaders` is disabled in
 *     `rate-limit.module.ts` rather than patched around here.
 *  3. **A thrown 429 still answers `200 OK` over HTTP.** Apollo's
 *     `preserveHttpStatusForExecutionErrors` plugin (on by default) resets the
 *     HTTP status to 200 for any executed operation carrying a `data` key. A
 *     throttled request is a valid GraphQL operation, so the throttle is
 *     signalled in the payload instead: the message is localized, and
 *     `extensions.status` carries the 429 for clients that inspect it. This
 *     is how every other API error in this service already reaches the
 *     browser, so no frontend change is needed to display it.
 *
 * Client identity: the default tracker uses `req.ip`, which behind a reverse
 * proxy is the proxy's own address and would put every client in one bucket.
 * `trust proxy` is set in `bootstrap()` so `req.ips` is populated, and the
 * left-most (original client) entry is used.
 */
@Injectable()
export class GraphqlThrottlerGuard extends ThrottlerGuard {
  /** Opt-out marker (`@SkipRateLimit()`), checked before anything else. */
  protected override async shouldSkip(context: ExecutionContext): Promise<boolean> {
    if (await super.shouldSkip(context)) return true;
    const handler = context.getHandler();
    const cls = context.getClass();
    return Boolean(
      this.reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT_KEY, [handler, cls]),
    );
  }

  /**
   * Resolve `req` for both plain HTTP routes and GraphQL executions.
   *
   * `res` is typed as present by the base class but is genuinely absent for
   * GraphQL (see note 2 above) — it is an empty object here, and callers must
   * not write to it.
   */
  protected override getRequestResponse(context: ExecutionContext): {
    req: Record<string, any>;
    res: Record<string, any>;
  } {
    // `getType()` is generic with a `ContextType` default that omits the
    // GraphQL value `@nestjs/graphql` registers, so the comparison is widened.
    const type: string = context.getType();
    if (type !== 'graphql') {
      return super.getRequestResponse(context);
    }
    const gql = GqlExecutionContext.create(context).getContext();
    return { req: gql?.req ?? {}, res: {} };
  }

  /**
   * Per-client identity. `req.ips` is ordered nearest-first by Express when
   * `trust proxy` is on, so the last entry is the original client.
   */
  protected override async getTracker(req: Record<string, any>): Promise<string> {
    const ips: unknown = req?.ips;
    if (Array.isArray(ips) && ips.length) return String(ips[ips.length - 1]);
    const forwarded: unknown = req?.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
      return forwarded.split(',')[0].trim();
    }
    return super.getTracker(req);
  }

  /**
   * Signal the throttle in the GraphQL payload rather than the HTTP status.
   *
   * Throwing is what actually enforces the limit. The retry hint travels in
   * the exception body because Apollo flattens an executed operation's HTTP
   * status back to 200 (see note 3 above).
   */
  protected override async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    const { req } = this.getRequestResponse(context);
    const seconds = Math.max(1, Math.ceil(detail.timeToBlockExpire / 1000));

    throw new ThrottledRequestException(
      formatMessage('RATE_LIMITED_REQUESTS', this.localeFor(req), { seconds }),
      seconds,
    );
  }

  /** Accept-Language of the throttled request, via the shared resolver. */
  private localeFor(req: Record<string, any>): 'en' | 'ja' {
    const header = req?.headers?.['accept-language'];
    return resolveLocale(Array.isArray(header) ? header[0] : header);
  }
}

/**
 * Carries the retry hint the stock `ThrottlerException` drops, so a client can
 * tell "retry in 5s" apart from "retry in an hour".
 */
export class ThrottledRequestException extends HttpException {
  constructor(
    message: string,
    readonly retryAfterSeconds: number,
  ) {
    super(
      { code: 'RATE_LIMITED_REQUESTS', message, retryAfterSeconds },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
import { Injectable, type ExecutionContext, type NestMiddleware } from '@nestjs/common';
import { runWithLocale } from './localized-errors';

/**
 * Captures Accept-Language per HTTP request so GraphQL resolvers/services
 * can localize thrown error messages (TODO_V3 #V3-1). The AsyncLocalStorage
 * store must be established synchronously within the request; Apollo's
 * context function runs inside the HTTP request lifecycle, so ALS set here
 * is visible there.
 */
@Injectable()
export class LocaleMiddleware implements NestMiddleware {
  use(req: { headers: Record<string, string | string[] | undefined> }, _res: unknown, next: () => void) {
    const header = req.headers['accept-language'];
    const acceptLanguage = Array.isArray(header) ? header[0] : header;
    runWithLocale(acceptLanguage, next);
  }
}
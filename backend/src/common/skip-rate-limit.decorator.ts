import { SetMetadata } from '@nestjs/common';

/**
 * Marks a route as exempt from rate limiting (TODO_V4 #V4-3).
 * Used for the health probe, which monitoring hits on a fixed cadence and
 * which is unauthenticated — throttling it would cause false alarms.
 */
export const SKIP_RATE_LIMIT_KEY = 'skipRateLimit';

export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT_KEY, true);
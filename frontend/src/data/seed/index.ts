/**
 * Seed fixture bundle.
 *
 * Split out of the former single `seedData.ts` so each concern can be read and
 * changed on its own: people (`agents`), team taxonomy (`teams`), canned
 * responses (`macros`), routing (`routingRules`), the ticket set (`tickets`)
 * and the `minutesAgo` helper (`time`).
 *
 * This barrel preserves the original import path, so callers only change the
 * module specifier, never the names they pull in.
 */
export * from './agents';
export * from './teams';
export * from './macros';
export * from './routingRules';
export * from './tickets';
export * from './time';
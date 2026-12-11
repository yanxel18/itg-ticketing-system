/**
 * Barrel for the GraphQL API surface.
 *
 * Split out of a single 730-line `ticketingApi.ts` on the section comments
 * that already separated it.
 *
 * This barrel exists so a caller only changes the specifier, not the names:
 * `import * as api from '../api/ticketingApi'` becomes
 * `import * as api from '../api/modules'` and nothing else moves. It also
 * keeps the `vi.mock()` call sites in the store specs pointing at one module.
 */
export * from './auth';
export * from './tickets';
export * from './comments';
export * from './subtasks';
export * from './macros';
export * from './routing';
export * from './users';
export * from './email';
export * from './permissions';
export * from './analytics';
export * from './reference';
export * from './search';
export * from './settings';
export * from './notifications';
export * from './presence';

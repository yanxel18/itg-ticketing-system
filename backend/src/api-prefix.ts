/**
 * Subpath deployment support (v2 #6, Traefik-ready).
 *
 * `API_PREFIX` (env) relocates the HTTP surface — e.g. `/ticketing-api/v1`:
 *  - REST/health routes move under the prefix (Nest `setGlobalPrefix`).
 *  - The GraphQL endpoint moves to `${prefix}/graphql`.
 * Empty/unset keeps the historical root layout (`/health`, `/graphql`),
 * so docker-compose deployments are unaffected.
 */
export function normalizeApiPrefix(value: string | undefined): string {
  const raw = (value ?? '').trim();
  if (raw === '' || raw === '/') return '';
  const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
  // Strip trailing slashes so `/ticketing-api/v1/` and `/ticketing-api/v1`
  // behave identically.
  return withSlash.replace(/\/+$/, '');
}

/** GraphQL endpoint path for a given (normalized) API prefix. */
export function graphQlPath(prefix: string): string {
  return prefix ? `${prefix}/graphql` : '/graphql';
}
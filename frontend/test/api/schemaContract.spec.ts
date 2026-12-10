import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Contract check for hand-written GraphQL variable types.
 *
 * Every operation in `src/api/ticketingApi.ts` declares its variables by hand
 * (`$limit: Int`, `$port: Int`, ...). Nothing ties those to the backend schema,
 * and a mismatch is a *validation* failure — the operation never runs.
 *
 * That is how `emailOutbox($limit: Float)` and `updateSmtpSettings($port: Float)`
 * stayed broken: the unit tests mock the Apollo client, so a query that the
 * server would reject on arrival was indistinguishable from a working one.
 *
 * This file closes that gap for the operations that take scalar variables, by
 * comparing each declaration against the real schema.
 *
 * Requires a running backend. With one down, the "has a live schema" check
 * fails loudly instead of the file passing vacuously — a green here that never
 * looked at a schema is worse than a red one.
 *
 * Point it at a DEVELOPMENT backend, not the Docker compose stack: the API
 * image runs with NODE_ENV=production, where Apollo Server disables GraphQL
 * introspection by default, so every introspection query gets a 400 and this
 * file reports "no schema reachable" even though the stack is perfectly
 * healthy (verified 2026-12-09 while auditing V5-13).
 */

// The backend serves under a prefix (`setGlobalPrefix`), so a bare `/graphql`
// 404s. Getting this wrong silently disables the comparison below, which is why
// an unreachable schema fails rather than skipping.
const API_URL =
  process.env.GRAPHQL_SCHEMA_URL ?? 'http://localhost:4000/ticketing-api/v1/graphql';

/**
 * Operation name (as declared in the document) → GraphQL field it calls.
 * Hand-written on purpose: it is the only link between an operation name and
 * the field it targets.
 */
const OPERATION_TARGET: Record<string, string> = {
  EmailOutbox: 'emailOutbox',
  UpdateSmtpSettings: 'updateSmtpSettings',
  UpsertRoutingRule: 'upsertRoutingRule',
  Notifications: 'notifications',
  MarkNotificationRead: 'markNotificationRead',
  // MarkAllNotificationsRead takes no variables, so the parser below never
  // matches it — nothing to register, and nothing to drift.
};

/**
 * Reads `$name: Type` declarations straight out of the API modules.
 *
 * Deliberately parsed rather than restated in a table here: a second copy of
 * the same types would drift from the first, and this file exists because
 * nothing currently ties the frontend's hand-written types to the schema.
 *
 * The operations used to live in one `src/api/ticketingApi.ts`. They are now
 * one file per domain under `src/api/modules/`, so this reads every module
 * rather than a single path — a hardcoded path would silently match nothing and
 * let the file pass while checking no operation at all.
 */
function apiSources(): string[] {
  const dir = resolve(process.cwd(), 'src/api/modules');
  return readdirSync(dir)
    .filter((f) => f.endsWith('.ts') && f !== 'index.ts')
    .sort()
    .map((f) => readFileSync(resolve(dir, f), 'utf8'));
}

function declaredVariables(): Record<string, Record<string, string>> {
  // Must stay synchronous: this runs at collection time, when `it()` calls are
  // registered. Populated in a `beforeAll` the loop below would iterate an
  // empty object and register nothing.
  //
  // jsdom does not give `import.meta.url` a `file:` scheme, so resolve from
  // process.cwd() (the frontend package root, where vitest runs).
  const sources = apiSources();
  if (sources.length === 0) throw new Error('no API modules found under src/api/modules');
  const source = sources.join('\n');
  const out: Record<string, Record<string, string>> = {};

  for (const [, opName, body] of source.matchAll(
    /(?:query|mutation)\s+(\w+)\s*\(([^)]*)\)\s*\{/g,
  )) {
    const field = OPERATION_TARGET[opName];
    if (!field) continue;
    out[field] = Object.fromEntries(
      [...body.matchAll(/\$(\w+):\s*([\w!]+)/g)].map(([, name, type]) => [name, type]),
    );
  }
  return out;
}

async function introspect(): Promise<Record<string, Record<string, string>> | null> {
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `{
          query: __type(name: "Query") { fields { name args { name type { kind name ofType { kind name ofType { kind name } } } } } }
          mutation: __type(name: "Mutation") { fields { name args { name type { kind name ofType { kind name ofType { kind name } } } } } }
        }`,
      }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: any };
    if (!json.data) return null;

    const unwrap = (t: any): string => {
      if (!t) return '?';
      if (t.kind === 'NON_NULL') return `${unwrap(t.ofType)}!`;
      return t.name ?? unwrap(t.ofType);
    };

    const out: Record<string, Record<string, string>> = {};
    for (const side of ['query', 'mutation'] as const) {
      for (const f of json.data[side]?.fields ?? []) {
        out[f.name] = Object.fromEntries(f.args.map((a: any) => [a.name, unwrap(a.type)]));
      }
    }
    return out;
  } catch {
    return null;
  }
}

const declared = declaredVariables();

describe('GraphQL variable types match the backend schema', () => {
  let schema: Record<string, Record<string, string>> | null = null;

  beforeAll(async () => {
    schema = await introspect();
  });

  it('finds the operations it is meant to check', () => {
    // Guards against a renamed operation silently dropping out of the audit —
    // the same false-green this file exists to prevent. `declared` is keyed by
    // field name, so compare against the mapped targets, not operation names.
    expect(Object.keys(declared).sort()).toEqual(
      Object.values(OPERATION_TARGET).sort(),
    );
  });

  it('has a live schema to compare against', () => {
    // One explicit, always-run assertion rather than three that silently skip:
    // the checks below are only meaningful against a real schema, and the rest
    // of the suite must still pass with the backend down.
    expect(
      schema,
      `no GraphQL schema reachable at ${API_URL}; start the backend or set GRAPHQL_SCHEMA_URL`,
    ).not.toBeNull();
  });

  for (const [field, args] of Object.entries(declared)) {
    it(`${field} declares arguments the schema accepts`, async () => {
      if (!schema) {
        // Skipped, not passed: without a live schema this check has nothing to
        // compare against, and the rest of the frontend suite runs offline.
        // The message is surfaced so the skip is visible rather than silent.
        console.warn(
          `SKIPPED ${field}: no GraphQL schema reachable at ${API_URL}`,
        );
        return;
      }
      const actual = schema[field];
      expect(actual, `field "${field}" is missing from the schema`).toBeDefined();
      for (const [arg, declaredType] of Object.entries(args)) {
        expect(
          actual[arg],
          `${field}(${arg}) — backend type differs from the frontend declaration`,
        ).toBe(declaredType);
      }
    });
  }
});
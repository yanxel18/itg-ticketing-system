/**
 * Environment-completeness guard (TODO_V5 #V5-13).
 *
 * Every deployment-specific value the backend reads from the environment
 * must be documented in `.env.example` — that file is the deployer's only
 * map of the configuration surface, and it has drifted before (SMTP_ENC_KEY
 * was read by the notifications service but missing from the example for
 * releases). This spec parses the actual `process.env.*` / `config.get`
 * call sites in `src/` and in `prisma/seed.ts` (the seed is deployment
 * configuration too — TODO_V5 V5-3) and fails on any key the example does
 * not declare.
 *
 * The spec asserts its own inputs are non-empty: a regex that silently
 * stops matching would otherwise pass green while checking nothing.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

// __dirname (not import.meta.url): the backend tsconfig compiles to
// CommonJS, which rejects import.meta; vitest's vite-node runtime
// provides __dirname for test files.
const BACKEND_ROOT = resolve(__dirname, '../..');
const SRC_DIR = join(BACKEND_ROOT, 'src');
const SEED_FILE = join(BACKEND_ROOT, 'prisma', 'seed.ts');
const ENV_EXAMPLE = join(BACKEND_ROOT, '.env.example');

/** Runtime flags, not deployment configuration — exempt from the guard. */
const EXEMPT = new Set(['NODE_ENV', 'CI']);

function listTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...listTsFiles(full));
    else if (entry.endsWith('.ts')) out.push(full);
  }
  return out;
}

function envKeysReadInSrc(): Set<string> {
  const keys = new Set<string>();
  const basePatterns = [
    /process\.env\.([A-Z_][A-Z0-9_]*)/g,
    /config\.get(?:<[^>]*>)?\(\s*'([A-Z_][A-Z0-9_]*)'/g,
  ];
  // The seed reads its surface through a parameter (optionsFromEnv(env)), so
  // `process.env.X` never appears literally in it; `env.X` reads are exactly
  // the seed's env surface.
  const files: Array<[string, RegExp[]]> = [
    ...listTsFiles(SRC_DIR).map((f): [string, RegExp[]] => [f, basePatterns]),
    [SEED_FILE, [...basePatterns, /\benv\.([A-Z_][A-Z0-9_]*)/g]],
  ];
  for (const [file, patterns] of files) {
    const text = readFileSync(file, 'utf8');
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) keys.add(match[1]);
    }
  }
  return keys;
}

function keysDeclaredInEnvExample(): Set<string> {
  const keys = new Set<string>();
  for (const line of readFileSync(ENV_EXAMPLE, 'utf8').split(/\r?\n/)) {
    const match = /^([A-Z_][A-Z0-9_]*)\s*=/.exec(line.trim());
    if (match) keys.add(match[1]);
  }
  return keys;
}

describe('.env.example environment completeness', () => {
  const read = envKeysReadInSrc();
  const declared = keysDeclaredInEnvExample();

  it('the source scan finds a non-trivial set of env keys (guard has teeth)', () => {
    // Sanity: if the regexes ever stop matching, every assertion below
    // would pass vacuously.
    expect(read.size).toBeGreaterThanOrEqual(8);
    expect(read.has('JWT_SECRET')).toBe(true);
    // The seed's env surface (V5-3) must be picked up by the scan itself.
    expect(read.has('SEED_DEMO_DATA')).toBe(true);
    expect(read.has('DATABASE_URL') || declared.has('DATABASE_URL')).toBe(true);
  });

  it('the example declares a non-trivial set of keys', () => {
    expect(declared.size).toBeGreaterThanOrEqual(10);
  });

  it('every env key read in src is documented in .env.example', () => {
    const undocumented = [...read].filter((k) => !EXEMPT.has(k) && !declared.has(k));
    expect(undocumented).toEqual([]);
  });
});
/**
 * Environment-completeness guard (TODO_V5 #V5-13).
 *
 * Every `VITE_*` variable the frontend reads — from `src/` (via
 * `config/env.ts` / `import.meta.env`) or from `vite.config.ts` (via
 * `loadEnv`) — must be declared in `.env.example`, the deployer's only map
 * of the frontend configuration surface. A variable read but not declared
 * is invisible to whoever configures a deployment.
 *
 * Paths resolve from `process.cwd()` (the frontend package root, where
 * vitest runs) — `import.meta.url` has no `file:` scheme under jsdom, a
 * trap recorded in the schemaContract spec.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = process.cwd();

function listFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    if (statSync(full).isDirectory()) out.push(...listFiles(full, exts));
    else if (exts.some((e) => entry.endsWith(e))) out.push(full);
  }
  return out;
}

function viteKeysRead(): Set<string> {
  const keys = new Set<string>();
  const patterns = [
    /\benv\(\s*'(VITE_[A-Z0-9_]*)'/g, // config/env.ts helper
    /import\.meta\.env\.(VITE_[A-Z0-9_]*)/g,
    /\benv\.(VITE_[A-Z0-9_]*)/g, // vite.config.ts loadEnv result
  ];
  const files = [...listFiles(resolve(ROOT, 'src'), ['.ts', '.tsx']), resolve(ROOT, 'vite.config.ts')];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) keys.add(match[1]);
    }
  }
  return keys;
}

function keysDeclaredInEnvExample(): Set<string> {
  const keys = new Set<string>();
  const text = readFileSync(resolve(ROOT, '.env.example'), 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const match = /^(VITE_[A-Z0-9_]*)\s*=/.exec(line.trim());
    if (match) keys.add(match[1]);
  }
  return keys;
}

describe('.env.example environment completeness', () => {
  const read = viteKeysRead();
  const declared = keysDeclaredInEnvExample();

  it('the source scan finds a non-trivial set of VITE_ keys (guard has teeth)', () => {
    // Sanity: if the regexes ever stop matching, the assertions below
    // would pass vacuously.
    expect(read.has('VITE_APP_TITLE')).toBe(true);
    expect(read.has('VITE_API_URL')).toBe(true);
    expect(read.has('VITE_BASE_PATH')).toBe(true);
  });

  it('every VITE_ key read in src or vite.config.ts is declared in .env.example', () => {
    const undocumented = [...read].filter((k) => !declared.has(k));
    expect(undocumented).toEqual([]);
  });

  it('every VITE_ key declared in vite-env.d.ts is declared in .env.example', () => {
    const text = readFileSync(resolve(ROOT, 'src/vite-env.d.ts'), 'utf8');
    const typed = new Set<string>();
    for (const match of text.matchAll(/readonly (VITE_[A-Z0-9_]*)\??:/g)) {
      typed.add(match[1]);
    }
    expect(typed.size).toBeGreaterThanOrEqual(4);
    const undeclared = [...typed].filter((k) => !declared.has(k));
    expect(undeclared).toEqual([]);
  });
});
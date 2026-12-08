import { defineConfig } from '@playwright/test';

/**
 * Config for capturing the documentation screenshots.
 *
 * Not part of the site build — Docusaurus ignores it. Run from `frontend/`,
 * which is where Playwright is installed:
 *
 *   cd frontend
 *   $env:NODE_PATH = (Resolve-Path node_modules).Path
 *   npx playwright test --config ..\docs\playwright.screenshots.config.ts
 *
 * `locale: 'ja-JP'` matters: the screenshots document the Japanese interface,
 * and matching an English label against this app silently times out.
 */
export default defineConfig({
  // Absolute, so the suite is found regardless of where the command was run.
  testDir: __dirname,
  testMatch: 'screenshots.spec.ts',
  timeout: 180_000,
  // Serial: each screen signs in, and signing in per test in parallel trips the
  // API's own login throttle (10/min).
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL: process.env.DOCS_SHOT_BASE ?? 'http://localhost:5173',
    locale: 'ja-JP',
  },
});
import { defineConfig } from '@playwright/test';

/**
 * TODO_V4 #V4-2 — Japanese layout audit.
 *
 * Deliberately *not* a general e2e suite. jsdom cannot measure layout, so this
 * drives the real app and asserts on geometry. It expects the dev servers to
 * already be running (backend :4000, frontend :5173); nothing here boots them.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.APP_URL ?? 'http://localhost:5173/ticketing/',
    // Japanese glyphs are wider than Latin ones; a fixed viewport is what makes
    // overflow reproducible.
    viewport: { width: 1440, height: 900 },
    locale: 'ja-JP',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
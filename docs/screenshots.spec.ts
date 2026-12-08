import { test, expect, type Page } from '@playwright/test';
import { resolve } from 'node:path';

/**
 * Captures the UI screenshots used by the documentation site.
 *
 * Run via `playwright.screenshots.config.ts` **from `frontend/`** — see
 * `static/img/screenshots/README.md` for the exact command and for why the
 * captured data is safe to commit.
 *
 * `frontend/` is required, not merely convenient: the config is resolved against
 * the runner's location, and running from elsewhere loads two copies of
 * `@playwright/test` (one via NODE_PATH, one local), which fails with
 * "Playwright Test did not expect test() to be called here".
 *
 * Screenshot paths are absolute for the same reason. They used to be relative,
 * which silently wrote a second copy of every image under whichever directory
 * the command happened to run from.
 *
 * One test per screen, and a generous per-test timeout: a single long-running
 * loop starves the whole run when one screen is slow to load.
 */

const BASE = process.env.DOCS_SHOT_BASE ?? 'http://localhost:5173';

// Resolved from this file's own location rather than the working directory:
// Playwright's runner cwd follows wherever the command was invoked, and a
// relative path silently writes a second copy of the screenshots under the
// caller's directory when run from elsewhere.
const OUT = resolve(__dirname, 'static/img/screenshots');
const ADMIN = { email: 'admin@acmecorp.com', password: 'Passw0rd!' };

async function signIn(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE);
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await page.locator('input[type="email"]').fill(ADMIN.email);
  await page.locator('input[type="password"]').fill(ADMIN.password);
  await page.locator('button[type="submit"]').first().click();
  await expect(page.locator('table tbody tr').first()).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(1200);
}

test('01 login', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE);
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${OUT}/01-login.png` });
});

test('02 queue', async ({ page }) => {
  await signIn(page);
  await page.screenshot({ path: `${OUT}/02-queue.png` });
});

test('03 detail', async ({ page }) => {
  await signIn(page);
  await page.locator('table tbody tr').first().click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/03-detail.png` });
});

// Sidebar titles in Japanese. Nav buttons carry a count badge in their text, so
// matching by substring resolves to an ancestor element and nothing navigates —
// match on the label prefix instead.
for (const [title, file] of [
  ['かんばんボード', '04-kanban'],
  ['分析ダッシュボード', '05-analytics'],
  ['ユーザー管理', '06-users'],
  ['メール通知', '07-email'],
  ['マイプロフィール', '08-profile'],
  ['更新履歴', '09-changelog'],
  ['マクロ＆管理設定', '10-macros'],
  ['設定', '11-settings'],
] as const) {
  test(file, async ({ page }) => {
    await signIn(page);
    await page.getByRole('button', { name: new RegExp(`^${title}`) }).first().click();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${OUT}/${file}.png` });
  });
}
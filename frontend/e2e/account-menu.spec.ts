import { test, expect, type Page } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';

/**
 * TODO_V5 #V5-14 — the header and the account menu.
 *
 * Two things are being proved here, and the second is the one that matters:
 *
 *  1. The header no longer carries controls that do nothing useful — the
 *     jump-to box (search already covers it) and the "acting as" agent
 *     selector (it swapped the session's identity in the browser only).
 *  2. Identity now lives on the sidebar avatar, and that control actually
 *     works: it opens, it is keyboard operable, it dismisses, and signing out
 *     really does return to the login screen with the data wiped.
 *
 * The controls are matched on role and on `data-account-menu` rather than on
 * label text, so the same file proves the Japanese bundle too — a missing key
 * in either bundle would show up as an untranslated string or an empty menu.
 *
 * Expects the dev servers to already be running (backend :4000, frontend
 * :5173); nothing here boots them.
 */

const ADMIN = { username: 'ad0000001', password: 'Passw0rd!' };

// Serial: the first test captures the session the later describes replay.
test.describe.configure({ mode: 'serial' });

/**
 * One signed-in session for the English tests.
 *
 * Signing in per test looked tidier but tripped the API's own login throttle
 * (10/min, TODO_V4 #V4-3) in the Japanese-layout audit, so the session is
 * captured once and replayed through `storageState`. It is captured by a real
 * test rather than a `beforeAll` hook: the hook's raw browser does not see the
 * `storageState` option the later describes declare, so the file it is meant to
 * produce is missing when those tests start.
 */
const authDir = 'e2e/.auth';
const enAuthFile = `${authDir}/en-admin.json`;

async function signIn(page: Page, lang: 'en' | 'ja') {
  await page.goto('/');
  await page.evaluate((language) => {
    window.localStorage.setItem('itsm-lang', language);
    window.localStorage.setItem('itsm-theme', 'light');
    window.localStorage.removeItem('itsm.token');
  }, lang);
  await page.reload();

  await page.locator('#login-username').fill(ADMIN.username);
  await page.locator('input[type="password"]').fill(ADMIN.password);
  await page.locator('button[type="submit"]').first().click();
  await expect(page.locator('input[type="password"]')).toHaveCount(0, { timeout: 30_000 });
}

test('capture a signed-in session for the rest of the file', async ({ page }) => {
  test.skip(existsSync(enAuthFile), 'session already captured');
  mkdirSync(authDir, { recursive: true });
  await signIn(page, 'en');
  await page.context().storageState({ path: enAuthFile });
});

const accountRoot = '[data-account-menu]';

test.describe('header and account menu', () => {
  test.use({ storageState: enAuthFile });

  test('the header keeps only the navigation button, search and New Ticket', async ({ page }) => {
    await page.goto('/');
    const header = page.locator('header');

    // Search is the only text field left in the header: the jump-to box is gone.
    await expect(header.locator('input[type="text"]')).toHaveCount(1);
    await expect(page.getByPlaceholder(/jump to/i)).toHaveCount(0);

    // The "acting as" selector was an identity swap in the browser, not a
    // role change — it must not come back as a bare <select>.
    await expect(header.locator('select')).toHaveCount(0);

    // Sign out moved to the account menu.
    await expect(header.getByRole('button', { name: /sign out/i })).toHaveCount(0);
    await expect(header.getByRole('button', { name: /new ticket/i })).toBeVisible();
  });

  test('the avatar menu opens, moves focus in, and dismisses', async ({ page }) => {
    await page.goto('/');
    const trigger = page.locator(`${accountRoot} button[aria-haspopup="menu"]`);
    await expect(trigger).toBeVisible();

    await trigger.click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem')).toHaveCount(2);
    // Opening lands focus on the first item, not back on the trigger.
    await expect(menu.getByRole('menuitem').first()).toBeFocused();

    // Escape closes and hands focus back.
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(trigger).toBeFocused();

    // Arrow keys open from the trigger and cycle the items.
    await trigger.press('ArrowDown');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem').first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem').nth(1)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(menu.getByRole('menuitem').first()).toBeFocused();

    // A click anywhere else dismisses it.
    await page.locator('h1').click();
    await expect(menu).toHaveCount(0);
  });

  test('My Profile navigates to the profile view', async ({ page }) => {
    await page.goto('/');
    await page.locator(`${accountRoot} button[aria-haspopup="menu"]`).click();
    await page.getByRole('menu').getByRole('menuitem').first().click();

    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(page.locator('h1')).toHaveText('My Profile');
  });

  test('the collapsed rail still exposes the account control', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /collapse sidebar/i }).click();
    await expect(page.locator('aside')).toHaveClass(/w-14/);

    const trigger = page.locator(`${accountRoot} button[aria-haspopup="menu"]`);
    await expect(trigger).toBeVisible();
    // Collapsed, the avatar is icon-only, so it needs an accessible name.
    await expect(trigger).toHaveAttribute('aria-label', 'Account');

    await trigger.click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    // The panel opens over the workspace rather than off-screen.
    const box = await menu.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(1440);
  });

  test('signing out returns to the login screen with the data wiped', async ({ page }) => {
    await page.goto('/');
    await page.locator(`${accountRoot} button[aria-haspopup="menu"]`).click();
    await page.getByRole('menu').getByRole('menuitem').nth(1).click();

    await expect(page.locator('#login-username')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('aside')).toHaveCount(0);
    await expect(page.locator('table')).toHaveCount(0);
    const token = await page.evaluate(() => window.localStorage.getItem('itsm.token'));
    expect(token).toBeNull();
  });
});

test.describe('account menu in Japanese', () => {
  test('both menu items and the role label are translated', async ({ page }) => {
    await signIn(page, 'ja');

    await page.locator(`${accountRoot} button[aria-haspopup="menu"]`).click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem').first()).toHaveText(/マイプロフィール/);
    await expect(menu.getByRole('menuitem').nth(1)).toHaveText(/サインアウト/);

    // The trigger shows the name and the localized role, not the raw enum.
    const trigger = page.locator(`${accountRoot} button[aria-haspopup="menu"]`);
    await expect(trigger).toContainText('管理者');
  });
});
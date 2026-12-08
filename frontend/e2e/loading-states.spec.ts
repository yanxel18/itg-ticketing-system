import { test, expect } from '@playwright/test';

/**
 * TODO_V2 #13 — skeleton loaders and the top progress line.
 *
 * These are timing-dependent, so the GraphQL endpoint is throttled through
 * `page.route`. On a LAN the first load finishes inside a frame and a skeleton
 * assertion would otherwise be a race rather than a check.
 *
 * The throttle is applied per test rather than globally: a slow *every* request
 * makes the suite slow for no benefit, and the interesting behaviour is the
 * transition from loading to loaded.
 */

const ADMIN = { email: 'admin@acmecorp.com', password: 'Passw0rd!' };

/** Delays every GraphQL response by `ms`, so loading states are observable. */
async function throttleApi(page: import('@playwright/test').Page, ms: number) {
  await page.route('**/ticketing-api/v1/graphql', async (route) => {
    await new Promise((r) => setTimeout(r, ms));
    await route.continue();
  });
}


/**
 * Opens a signed-out session and starts loading with the API throttled.
 *
 * The order matters and is shared by every test here: navigate, clear the
 * token, *then* install the throttle. Registering the route before the first
 * navigation delays that navigation's own boot call, so the login form has not
 * rendered yet when the test goes to use it — and the test then passes or
 * fails depending on whether an earlier test already signed in.
 */
async function startSignedOutLoad(
  page: import('@playwright/test').Page,
  delayMs = 2500,
  theme?: 'light' | 'dark',
) {
  // Navigate, sign in, and only *then* start throttling.
  //
  // Reloading is the wrong way to re-enter the app here: the store is created
  // once per page, and `ticketsLoading` only goes true inside `bootstrap()`,
  // which a reload does not re-run without a fresh session. Signing in drives
  // `bootstrap()` directly, so the loading state is entered for real rather
  // than simulated.
  await page.goto('/');
  await page.evaluate(
    ([tokenKey, themePref]) => {
      window.localStorage.removeItem(tokenKey);
      // Seeded before boot so `bootstrap()` and the theme store both read it.
      if (themePref) window.localStorage.setItem('itsm-theme', themePref);
    },
    ['itsm.token', theme ?? null],
  );
  await page.reload();

  await page.locator('input[type="email"]').fill(ADMIN.email);
  await page.locator('input[type="password"]').fill(ADMIN.password);

  await throttleApi(page, delayMs);
  await page.locator('button[type="submit"]').first().click();
}

/** Signs in with the seeded admin account and waits for the queue to render. */
async function signInAndWait(page: import('@playwright/test').Page) {
  await page.locator('input[type="email"]').fill(ADMIN.email);
  await page.locator('input[type="password"]').fill(ADMIN.password);
  await page.locator('button[type="submit"]').first().click();
  await expect(page.locator('table tbody tr').first()).toBeVisible({ timeout: 30_000 });
}

test.describe('loading states', () => {
  test('a slow first load shows skeletons and a progress line', async ({ page }) => {
    // `startSignedOutLoad` already signed in and throttled the resulting load.
    await startSignedOutLoad(page);

    // The progress line must appear while requests are outstanding.
    //
    // Matched on the element's position and role rather than on a utility
    // class name: an earlier version selected the animation class literally,
    // and it broke the moment the class was rewritten — the test was checking
    // how the code was spelled, not that the bar was there.
    await expect(page.locator('.fixed.top-0 > div')).toBeVisible({ timeout: 10_000 });

    // Placeholder tiles must be visible rather than an empty page.
    await expect(page.locator('.animate-pulse').first()).toBeVisible({ timeout: 10_000 });

    await page.screenshot({ path: 'test-results/loading-skeletons.png' });

    await expect(page.locator('table tbody tr').first()).toBeVisible({ timeout: 30_000 });

    // Once data lands the placeholders are gone — otherwise the shimmer would
    // sit on top of real content.
    await expect.poll(() => page.locator('.animate-pulse').count(), { timeout: 15_000 }).toBe(0);

    // And the progress line must not linger once the work is done.
    await expect(page.locator('.fixed.top-0')).toHaveCount(0, { timeout: 10_000 });
  });

  test('the KPI row and queue skeletons appear together on first load', async ({ page }) => {
    await startSignedOutLoad(page);
    await expect(page.locator('table tbody tr').first()).toBeVisible({ timeout: 30_000 });

    // Asserted with waiting locators rather than a single `evaluate` right
    // after the click: the click returns as soon as the request is *sent*, so
    // reading the DOM immediately races the render it is meant to observe.
    const kpi = page.locator('.grid .animate-pulse').first();
    const table = page.locator('table .animate-pulse').first();
    await expect(kpi, 'KPI placeholders should render').toBeVisible({ timeout: 10_000 });
    await expect(table, 'queue placeholders should render').toBeVisible({ timeout: 10_000 });

    await expect(page.locator('table tbody tr').first()).toBeVisible({ timeout: 30_000 });
  });

  test('returning to a loaded view does not re-show skeletons', async ({ page }) => {
    // No throttle here: this test is about what a *fast* return visit looks
    // like, and throttling would change the behaviour under test.
    await page.goto('/');
    await page.evaluate(() => window.localStorage.removeItem('itsm.token'));
    await page.reload();
    await signInAndWait(page);
    await page.waitForTimeout(1500);

    const before = await page.evaluate(() => document.querySelectorAll('table tbody tr').length);
    expect(before, 'the queue should have loaded').toBeGreaterThan(0);

    // Navigate away and back: the normal way a user re-reads data. The rows
    // already on screen must stay, with the progress line as the only feedback.
    //
    // Labels are Japanese: `playwright.config.ts` sets the browser locale to
    // `ja-JP`, so the app resolves to Japanese regardless of any English string
    // typed here. Matching on English silently times out instead.
    await page.locator('nav button, nav a').filter({ hasText: '更新履歴' }).first().click();
    await page.waitForTimeout(800);
    await page.locator('nav button, nav a').filter({ hasText: '全チケット' }).first().click();
    await page.waitForTimeout(300);

    const during = await page.evaluate(() => ({
      pulse: document.querySelectorAll('table .animate-pulse').length,
      rows: document.querySelectorAll('table tbody tr').length,
    }));
    expect(during.pulse, 'a returning visit must not blank the table').toBe(0);
    expect(during.rows, 'existing rows must stay on screen').toBe(before);
  });

  test('placeholders fit in Japanese and do not overflow', async ({ page }) => {
    // This suite runs under `ja-JP` (see playwright.config.ts), so the
    // placeholders are exercised with the same wider-glyph concern as the
    // TODO_V4 #V4-2 layout audit.
    await startSignedOutLoad(page, 3000);

    await expect(page.locator('.animate-pulse').first()).toBeVisible({ timeout: 15_000 });

    // Confirm the check is actually running in Japanese rather than silently
    // measuring the English layout.
    expect(await page.evaluate(() => document.documentElement.lang)).toBe('ja');

    // Horizontal page overflow is the defect class #V4-2 established.
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(overflow.scroll - overflow.client, 'no horizontal overflow while loading').toBeLessThanOrEqual(1);

    const clipped = await page.evaluate(
      () =>
        Array.from(document.querySelectorAll('.animate-pulse')).filter(
          (el) => el.scrollWidth - el.clientWidth > 1,
        ).length,
    );
    expect(clipped, 'placeholders must not clip their own box').toBe(0);

    await page.screenshot({ path: 'test-results/ja-skeleton.png' });
  });

  test('placeholders take the dark-theme colour', async ({ page }) => {
    // The app themes via CSS overrides in `index.css` (`.bg-slate-200` is
    // remapped to a theme variable), not Tailwind `dark:` variants, so the
    // assertion is on the *computed* colour rather than a class name.
    // Dark theme must be set before boot, and the load must go through
    // `startSignedOutLoad` so `bootstrap()` actually runs — throttling without
    // signing in leaves the app on the login screen, with nothing to skeleton.
    // The preference is written by `startSignedOutLoad` before the token is
    // cleared, not by `addInitScript`: that also runs against a document with
    // no storage origin, and a later `reload` would not re-run `bootstrap()`.
    await startSignedOutLoad(page, 3000, 'dark');

    await expect(page.locator('.animate-pulse').first()).toBeVisible({ timeout: 15_000 });

    const info = await page.evaluate(() => {
      const el = document.querySelector('.animate-pulse') as HTMLElement | null;
      return {
        dark: document.documentElement.classList.contains('dark'),
        bg: el ? getComputedStyle(el).backgroundColor : null,
      };
    });
    expect(info.dark, 'dark theme must be applied for this check to mean anything').toBe(true);
    // Light-theme slate-200 is rgb(226,232,240); the dark override is much
    // darker. Asserting "not the light value" catches a skeleton that ignores
    // the theme without hard-coding one exact dark shade.
    expect(info.bg, 'placeholder should use the themed colour').not.toBe('rgb(226, 232, 240)');

    // No theme reset needed: Playwright gives each test a fresh context, and
    // touching `localStorage` here can run against a document that has none.
  });

  test('placeholders are hidden from assistive technology', async ({ page }) => {
    await startSignedOutLoad(page);
    await expect(page.locator('.animate-pulse').first()).toBeVisible({ timeout: 10_000 });

    // A shimmering div conveys nothing to a screen reader; every placeholder
    // must be aria-hidden rather than announced as noise.
    const exposed = await page.evaluate(
      () =>
        Array.from(document.querySelectorAll('.animate-pulse')).filter((el) => {
          const inHidden = el.closest('[aria-hidden="true"]');
          return !inHidden;
        }).length,
    );
    expect(exposed, 'placeholders must not be exposed to assistive tech').toBe(0);

    await expect(page.locator('table tbody tr').first()).toBeVisible({ timeout: 30_000 });
  });
});
import { test, expect, chromium, type Page } from '@playwright/test';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

/**
 * TODO_V4 #V4-2 — verify every screen in Japanese.
 *
 * Japanese strings run longer than English and CJK has no word breaks, so a
 * fixed width, a `truncate`, or a `whitespace-nowrap` row that looked fine in
 * EN silently clips or wraps in JA. jsdom cannot measure any of that, so this
 * drives the real app and checks geometry rather than text content.
 *
 * The check is deliberately conservative: it reports *overflow* (content wider
 * than its own box) and *clipping* (a `truncate`/`nowrap` element hiding text).
 * It does not try to assert aesthetics — only a human can judge those, which is
 * what the screenshots are for.
 */

const ADMIN = { username: 'ad0000001', password: 'Passw0rd!' };

/** Sidebar entries, matched on the Japanese label the UI actually renders. */
const SCREENS: { file: string; label: string }[] = [
  { file: 'queue', label: '全チケット' },
  { file: 'my-queue', label: '担当キュー' },
  { file: 'sla-risk', label: '重大・SLA違反リスク' },
  { file: 'kanban', label: 'かんばんボード' },
  { file: 'analytics', label: '分析ダッシュボード' },
  { file: 'users', label: 'ユーザー管理' },
  { file: 'profile', label: 'マイプロフィール' },
  { file: 'macros', label: 'マクロ' },
  { file: 'email-notifications', label: 'メール通知' },
  { file: 'settings', label: '設定' },
  { file: 'changelog', label: '更新履歴' },
];

type Box = { text: string; scrollWidth: number; clientWidth: number };

/**
 * What counts as a defect, and what does not.
 *
 * Two earlier drafts measured the wrong thing and both are worth recording,
 * because the failure mode is easy to repeat:
 *
 *  - Flagging *every* overflowing element reported a wall of seeded English
 *    ticket titles. Those are `truncate`d on purpose.
 *  - Excluding only elements with a `title` still flagged every truncated
 *    ticket *description*, because the table truncates them without a tooltip.
 *
 * Both are **record data**, not UI chrome, and truncating a long title in a
 * table column is correct behaviour in any language. This audit is about
 * whether the app's own Japanese labels fit, so the measurement is scoped to
 * chrome: the sidebar/header, and inside `main` only elements that carry no
 * record data. Record regions are excluded by selector rather than inferred.
 */

/** Regions that render user records; their overflow is data, not a defect. */
const RECORD_SELECTORS = 'table, [data-record], [data-ticket-card], [data-kanban-card]';

/** Elements whose text is wider than their own box — the primary JA symptom. */
async function findOverflow(page: Page, selector: string): Promise<Box[]> {
  return page.locator(selector).evaluateAll((nodes, recordSel) =>
    nodes
      .filter((el) => {
        const r = el.getBoundingClientRect();
        // Collapsed or decorative nodes have no box to overflow.
        return r.width > 0 && r.height > 0;
      })
      .filter((el) => el.scrollWidth - el.clientWidth > 1)
      .filter((el) => !el.closest(recordSel))
      .filter((el) => !el.hasAttribute('title'))
      .filter((el) => !el.querySelector('*'))
      .map((el) => ({
        text: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60),
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      })),
    RECORD_SELECTORS,
  );
}

/**
 * Text hidden by `truncate` / `ellipsis` / `nowrap` in the app's own chrome.
 * An unmarked clip is the real defect: the user cannot read the rest of a
 * Japanese label and has no way to reveal it.
 */
async function findClipped(page: Page, selector: string): Promise<Box[]> {
  return page.locator(selector).evaluateAll((nodes, recordSel) =>
    nodes
      .filter((el) => {
        if (el.hasAttribute('title') || el.closest(recordSel)) return false;
        const s = getComputedStyle(el);
        const clips =
          s.textOverflow === 'ellipsis' || s.overflow === 'hidden' || s.whiteSpace === 'nowrap';
        return clips && el.scrollWidth - el.clientWidth > 1;
      })
      .map((el) => ({
        text: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60),
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      })),
    RECORD_SELECTORS,
  );
}

async function signInInJapanese(page: Page) {
  await page.goto('/');
  await page.evaluate(() => {
    window.localStorage.setItem('itsm-lang', 'ja');
    window.localStorage.setItem('itsm-theme', 'light');
  });
  await page.reload();

  const username = page.locator('#login-username');
  if (await username.count()) {
    await username.fill(ADMIN.username);
    await page.locator('input[type="password"]').fill(ADMIN.password);
    await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(2500);
  }
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
}

/**
 * One signed-in session for the whole file.
 *
 * Signing in per test looked tidier but tripped the API's own login throttle
 * (10/min, TODO_V4 #V4-3), so later tests failed on a stuck login screen
 * rather than on anything layout-related. A layout audit has nothing to gain
 * from re-authenticating eleven times.
 */
test.describe.configure({ mode: 'serial' });

const authDir = 'e2e/.auth';
const authFile = `${authDir}/ja-admin.json`;

/** Signs in once and persists the token for the rest of the run. */
async function ensureSession() {
  if (existsSync(authFile)) return;
  mkdirSync(authDir, { recursive: true });

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await signInInJapanese(page);
  await page.context().storageState({ path: authFile });
  await browser.close();
}

test.beforeAll(async () => {
  await ensureSession();
});

test.describe('Japanese layout audit', () => {
  test('the login screen fits in Japanese', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      window.localStorage.setItem('itsm-lang', 'ja');
      window.localStorage.removeItem('itsm.token');
    });
    await page.reload();

    await expect(page.locator('#login-username').first()).toBeVisible();
    expect(await findOverflow(page, 'button, label, h1, h2, p, span')).toEqual([]);
    await page.screenshot({ path: 'test-results/ja-login.png', fullPage: true });
  });

  test.describe('signed in', () => {
    test.use({ storageState: authFile });

    test.beforeEach(async ({ page }) => {
      // The persisted state carries the token; language and theme are UI
      // preferences, so they are re-applied rather than stored.
      await page.addInitScript(() => {
        window.localStorage.setItem('itsm-lang', 'ja');
        window.localStorage.setItem('itsm-theme', 'light');
      });
      await page.goto('/');
      await expect(page.locator('input[type="password"]')).toHaveCount(0, {
        timeout: 20_000,
      });
    });

    test('the document language follows the Japanese choice', async ({ page }) => {
      // `index.html` ships lang="en"; a stored JA preference must still produce
      // lang="ja", or assistive tech reads Japanese with an English voice.
      expect(await page.evaluate(() => document.documentElement.lang)).toBe('ja');
    });

    test('the persistent chrome fits in Japanese', async ({ page }) => {
      // Assert the chrome is actually being measured. Both checks below pass on
      // an empty result, so without this a renamed nav selector would turn the
      // audit into a no-op that still reports green.
      expect(await page.locator('nav *, aside *').count()).toBeGreaterThan(10);
      expect(await findOverflow(page, 'nav *, aside *')).toEqual([]);
      expect(await findClipped(page, 'nav *, aside *')).toEqual([]);
    });

    for (const screen of SCREENS) {
      test(`${screen.file} does not overflow in Japanese`, async ({ page }) => {
        const link = page.locator('nav button, nav a').filter({ hasText: screen.label });
        await expect(link.first()).toBeVisible();
        await link.first().click();
        await page.waitForTimeout(1500);

        // Page-level overflow drags a scrollbar and pushes controls off-screen.
        const doc = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(
          doc.scrollWidth - doc.clientWidth,
          `horizontal page overflow on ${screen.file}`,
        ).toBeLessThanOrEqual(1);

        // Same guard as the chrome check: a screen that failed to render would
        // otherwise "pass" by offering nothing to overflow.
        //
        // Poll rather than read the count once. The analytics dashboard's data
        // query can outlast the settle wait above on a cold cache, and a
        // one-shot count then lands on the ~10-element loading placeholder
        // (`RangeBar` + the loading/no-data box in `AnalyticsView`) and reports
        // a false "nothing rendered". The poll still fails on a genuinely blank
        // screen, so the guard's purpose is unchanged.
        await expect
          .poll(() => page.locator('main *').count(), {
            timeout: 15_000,
            message: `nothing rendered under main on ${screen.file}`,
          })
          .toBeGreaterThan(10);

        expect(
          await findOverflow(page, 'main *'),
          `overflowing elements on ${screen.file}`,
        ).toEqual([]);

        await page.screenshot({ path: `test-results/ja-${screen.file}.png`, fullPage: true });
      });
    }

    for (const screen of ['queue', 'kanban', 'analytics', 'settings']) {
      test(`${screen} fits in Japanese under the dark theme`, async ({ page }) => {
        const link = page.locator('nav button, nav a').filter({
          hasText: SCREENS.find((s) => s.file === screen)!.label,
        });
        await link.first().click();
        await page.waitForTimeout(1200);

        // Toggle through the real control rather than writing localStorage and
        // reloading: a reload re-runs the store init, which restores the
        // light preference baked into the persisted session state and the test
        // would then silently re-check the light layout.
        await page
          .getByRole('radiogroup', { name: 'テーマ' })
          .getByRole('radio', { name: 'ダーク' })
          .click();

        // Confirm the theme actually applied — otherwise this silently re-runs
        // the light-theme check and reports a second green.
        await expect
          .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')), {
            message: `dark theme did not apply on ${screen}`,
          })
          .toBe(true);

        expect(
          await page.locator('main *').count(),
          `nothing rendered under main on ${screen} (dark)`,
        ).toBeGreaterThan(10);

        expect(
          await findOverflow(page, 'main *'),
          `overflowing elements on ${screen} (dark)`,
        ).toEqual([]);

        await page.screenshot({ path: `test-results/ja-dark-${screen}.png`, fullPage: true });
      });
    }

    test('ticket table cells and badges survive Japanese labels', async ({ page }) => {
      const link = page.locator('nav button, nav a').filter({ hasText: '全チケット' });
      await link.first().click();
      await page.waitForTimeout(1500);
      const table = page.locator('table').first();
      await expect(table).toBeVisible();
      // Guard the guard: a header-less or empty table would report no clipping.
      expect(await table.locator('th, td').count()).toBeGreaterThan(5);
      expect(await findClipped(page, 'table th, table td')).toEqual([]);
    });
  });
});
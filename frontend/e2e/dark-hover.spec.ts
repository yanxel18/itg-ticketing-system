import { expect, test, type Page } from '@playwright/test';

/**
 * TODO_V5 #V5-19 — dark-mode hover states.
 *
 * `frontend/src/index.css` remaps Tailwind's neutral slate scale onto CSS
 * variables so components need no `dark:` variants. For the plain utilities that
 * works by *source order*: Tailwind emits them before the file's own rules. It
 * does not extend to `:hover` — Tailwind emits its `:hover` utilities after this
 * file's rules, so an unscoped restatement loses and every hover painted the
 * light palette in dark mode (measured: the account trigger hovered to
 * rgb(241,245,249) on rgb(241,245,249) text). Scoping the restatement to `.dark`
 * wins on specificity instead of order, and matches nothing in light mode.
 *
 * The tests drive the cascade with **synthetic elements** rather than through the
 * app: the defect lives in the stylesheet, the pilot queue may legitimately be
 * empty, and a synthetic button keeps the assertion about CSS instead of about
 * whichever record happens to be loaded. No sign-in and no backend are needed —
 * only the dev server.
 *
 * The light-mode expectations are Tailwind's raw values, which is what was
 * already rendering before the fix: an unscoped restatement never won there
 * either, so scoping it changes nothing in light.
 */

type StyleProp = 'backgroundColor' | 'color' | 'borderTopColor';

const CASES: { label: string; classes: string; prop: StyleProp; dark: string; light: string }[] = [
  { label: 'bg-slate-50', classes: 'hover:bg-slate-50', prop: 'backgroundColor', dark: 'rgb(30, 41, 59)', light: 'rgb(248, 250, 252)' },
  { label: 'bg-slate-50/60', classes: 'hover:bg-slate-50/60', prop: 'backgroundColor', dark: 'rgb(30, 41, 59)', light: 'rgba(248, 250, 252, 0.6)' },
  { label: 'bg-slate-100', classes: 'hover:bg-slate-100', prop: 'backgroundColor', dark: 'rgb(51, 65, 85)', light: 'rgb(241, 245, 249)' },
  { label: 'bg-slate-200', classes: 'hover:bg-slate-200', prop: 'backgroundColor', dark: 'rgb(51, 65, 85)', light: 'rgb(226, 232, 240)' },
  { label: 'border-slate-300', classes: 'hover:border-slate-300', prop: 'borderTopColor', dark: 'rgb(71, 85, 105)', light: 'rgb(203, 213, 225)' },
  { label: 'text-slate-600', classes: 'text-slate-400 hover:text-slate-600', prop: 'color', dark: 'rgb(226, 232, 240)', light: 'rgb(71, 85, 105)' },
  { label: 'text-slate-700', classes: 'text-slate-500 hover:text-slate-700', prop: 'color', dark: 'rgb(226, 232, 240)', light: 'rgb(51, 65, 85)' },
  { label: 'bg-red-50', classes: 'hover:bg-red-50', prop: 'backgroundColor', dark: 'rgba(239, 68, 68, 0.18)', light: 'rgb(254, 242, 242)' },
  { label: 'text-red-500', classes: 'text-slate-400 hover:text-red-500', prop: 'color', dark: 'rgb(252, 165, 165)', light: 'rgb(239, 68, 68)' },
  { label: 'text-indigo-600', classes: 'text-slate-400 hover:text-indigo-600', prop: 'color', dark: 'rgb(165, 180, 252)', light: 'rgb(79, 70, 229)' },
];

/** Hover a throwaway element carrying `classes` and read one computed property. */
async function hoverValue(page: Page, classes: string, prop: StyleProp) {
  await page.evaluate((cls) => {
    const el = document.createElement('button');
    el.className = cls;
    el.dataset.hoverProbe = '1';
    // Above the app's own stacking contexts, so nothing can intercept the pointer.
    el.style.cssText = 'position:fixed;left:0;top:0;width:80px;height:30px;z-index:2147483647;';
    document.body.appendChild(el);
  }, classes);

  const probe = page.locator('[data-hover-probe="1"]');
  const box = await probe.boundingBox();
  if (!box) throw new Error('the probe element has no box');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);

  const styles = await probe.evaluate((node) => {
    const cs = getComputedStyle(node);
    return {
      backgroundColor: cs.backgroundColor,
      color: cs.color,
      borderTopColor: cs.borderTopColor,
    };
  });
  await probe.evaluate((node) => node.remove());
  // Move off the probe so the next case cannot inherit a stale :hover.
  await page.mouse.move(700, 400);
  return styles[prop];
}

for (const theme of ['dark', 'light'] as const) {
  test.describe(`hover states in ${theme} mode`, () => {
    test.beforeEach(async ({ page }) => {
      // Cut the webfont off before navigating. index.html loads Poppins from the
      // Google Fonts CDN and the inline no-flash <script> sits *after* that
      // stylesheet link — a classic script blocks the HTML parser until every
      // preceding stylesheet settles, so on a network where the CDN stalls the
      // whole navigation waits it out. Measured: ~48s per test (16 min for this
      // file) and it waited for `domcontentloaded` too, so narrowing the barrier
      // does not help. The typeface is irrelevant to a cascade assertion.
      await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
      await page.route('https://fonts.gstatic.com/**', (route) => route.abort());
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      // Set the stored preference and let the store apply it, rather than
      // forcing the class by hand — that is the path a real user takes.
      await page.evaluate((pref) => window.localStorage.setItem('itsm-theme', pref), theme);
      await page.reload({ waitUntil: 'domcontentloaded' });
      // Prove the preference actually landed before measuring anything: without
      // this, every dark assertion below would pass vacuously against a light
      // page. The class is applied by the inline script in index.html, so this
      // holds even if the app itself cannot reach the backend.
      const darkClass = /(^|\s)dark(\s|$)/;
      if (theme === 'dark') await expect(page.locator('html')).toHaveClass(darkClass);
      else await expect(page.locator('html')).not.toHaveClass(darkClass);
    });

    for (const c of CASES) {
      test(`${c.label} resolves to the ${theme} value`, async ({ page }) => {
        await expect
          .poll(async () => hoverValue(page, c.classes, c.prop), { timeout: 10_000 })
          .toBe(theme === 'dark' ? c.dark : c.light);
      });
    }
  });
}

import { test, expect, type Page } from '@playwright/test';

/**
 * TODO_V5 #V5-17 — grouped global-search results panel.
 *
 * The header search box is the single lookup entry point: hits are grouped
 * by doc type, empty groups never render, and selecting a result routes to
 * the matching view. Two things here can only be proven against the running
 * stack, so this spec covers them:
 *
 *  1. The permission gate is visible. ES is type-scoped but NOT row-scoped,
 *     and the frontend intersects ticket/audit hits with the caller's queue
 *     (V5-15 read scope). The same query that shows a ユーザー group to the
 *     admin must show a plain empty state to a requester — and a ticket the
 *     requester may not open must not appear even though ES returned it.
 *  2. Keyboard operation (APG combobox-with-listbox) and result routing
 *     actually move the app.
 *
 * Prerequisites: the backend AND Elasticsearch must both be running — the
 * panel deliberately stays hidden when ES is down (that degraded path is the
 * queue's client-side fallback, not this panel).
 *
 * Fixtures: two probe tickets (one filed by the temp REQUESTER, one by the
 * admin, the admin's carrying a distinctive team) and the temp account
 * itself, all cleaned up in `afterAll`. `indexDoc` writes with
 * `refresh: false`, so `beforeAll` ends with `reindexSearch` (bulk write,
 * `refresh: true`) to make the probes searchable.
 *
 * The suite runs under `ja-JP` (playwright.config.ts), so the visible strings
 * asserted in the main block are the Japanese ones; a nested describe overrides
 * the context locale to `en-US` to prove the panel renders in English too
 * (the app falls back to `navigator.language` when no preference is stored,
 * and every fresh Playwright context starts with an empty localStorage).
 */

const API_URL = process.env.GRAPHQL_SCHEMA_URL ?? 'http://localhost:4000/graphql';
const ADMIN = { username: 'ad0000001', password: 'Passw0rd!' };

const TEMP_USER = {
  username: 'v517probe',
  email: 'v5-17-probe@acmecorp.example',
  password: 'Passw0rd!',
  base: 'CCTY',
  title: 'V5-17 Probe Dept',
};

/** Distinctive token: appears only in the two probe tickets' descriptions. */
const TOKEN = 'quantumflurbish';
const SUBJECT_A = 'V5-17 search probe network outage';
const SUBJECT_B = 'V5-17 search probe billing portal';
const TEAM = 'Quantum Team';
/** Matches exactly one doc: the admin's user record (username is in body). */
const USER_QUERY = 'ad0000001';
/** Matches the admin user doc, audit docs (actor name) — never a ticket. */
const AUDIT_QUERY = 'System Admin';

/** Japanese strings the panel is asserted against (see locale files). */
const JA = {
  resultsAria: '検索結果',
  groupTicket: 'チケット',
  groupUser: 'ユーザー',
  groupTeam: 'チーム',
  groupAudit: '活動履歴',
  keyboardHint: '↑↓で移動 · Enterで開く · Escで閉じる',
  emptyHint: 'チケット番号、氏名、キーワードでお試しください。',
  labelTeam: 'チーム',
  emptyFor: (query: string) => `「${query}」に一致する結果はありません`,
};

async function gql<T>(
  token: string | null,
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = (await res.json()) as { data?: T; errors?: unknown };
  if (json.errors) throw new Error(`GraphQL errors: ${JSON.stringify(json.errors)}`);
  return json.data as T;
}

const LOGIN = `mutation Login($username: String!, $password: String!) {
  login(username: $username, password: $password) { accessToken }
}`;

async function signIn(page: Page, creds: { username: string; password: string }) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => window.localStorage.removeItem('itsm.token'));
  // domcontentloaded, not the default "load": the Poppins CDN stylesheet in
  // index.html can stall the load event behind the corporate proxy, and the
  // app boots from the DOM alone.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#login-username').fill(creds.username);
  await page.locator('input[type="password"]').fill(creds.password);
  await page.locator('button[type="submit"]').first().click();
  await expect(page.locator('table tbody tr').first()).toBeVisible({ timeout: 30_000 });
}

/** The header search input — the only explicit ARIA combobox in the app. */
function searchInput(page: Page) {
  return page.locator('header input[role="combobox"]');
}

function listbox(page: Page) {
  return page.getByRole('listbox', { name: JA.resultsAria });
}

function group(page: Page, name: string) {
  return listbox(page).getByRole('group', { name, exact: true });
}

/** The desktop filter bar (same selector as the V5-16 spec). */
function desktopBar(page: Page) {
  return page.locator('div.flex.flex-wrap.items-end.gap-2:visible');
}

function rowsWith(page: Page, text: string) {
  return page.locator('table tbody tr').filter({ hasText: text });
}

let adminToken: string;
let adminUserId: string;
let ticketA: { id: string; ticketNumber: string };
let ticketB: { id: string; ticketNumber: string };

async function deleteTempUser() {
  const users = await gql<{ users: { id: string; username: string }[] }>(
    adminToken,
    `query { users { id username } }`,
  );
  const leftover = users.users.find((u) => u.username === TEMP_USER.username);
  if (leftover) {
    await gql(adminToken, `mutation ($id: String!) { deleteUser(id: $id) }`, {
      id: leftover.id,
    }).catch(() => undefined);
  }
}

test.describe('grouped search results', () => {
  test.beforeEach(async ({ page }) => {
    // Known trap (V5-19): the inline no-flash script sits after the Google
    // Fonts <link>, and a classic script blocks the parser on preceding
    // stylesheets — on networks where fonts.googleapis.com hangs (corporate
    // proxy) every navigation stalls ~20s regardless of waitUntil. Aborting
    // the font hosts keeps the suite measuring the app.
    await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
    await page.route('https://fonts.gstatic.com/**', (route) => route.abort());
  });

  test.beforeAll(async () => {
    const admin = await gql<{ login: { accessToken: string } }>(null, LOGIN, { ...ADMIN });
    adminToken = admin.login.accessToken;

    // The admin's own user id — the user-result routing test asserts on the
    // highlighted row, which is keyed by data-user-id.
    const roster = await gql<{ users: { id: string; username: string }[] }>(
      adminToken,
      `query { users { id username } }`,
    );
    adminUserId = roster.users.find((u) => u.username === ADMIN.username)?.id ?? '';
    expect(adminUserId).toBeTruthy();

    // Clean leftovers from a crashed run: tickets first (FK from users).
    const stale = await gql<{ tickets: { id: string; subject: string }[] }>(
      adminToken,
      `query { tickets { id subject } }`,
    );
    for (const t of stale.tickets.filter((t) => t.subject.startsWith('V5-17 search probe'))) {
      await gql(adminToken, `mutation ($id: ID!) { deleteTicket(id: $id) }`, { id: t.id }).catch(
        () => undefined,
      );
    }
    await deleteTempUser();

    const created = await gql<{ createUser: { id: string } }>(
      adminToken,
      `mutation ($input: CreateUserInput!) { createUser(input: $input) { id } }`,
      {
        input: {
          email: TEMP_USER.email,
          username: TEMP_USER.username,
          name: 'V5-17 Probe Requester',
          role: 'REQUESTER',
          base: TEMP_USER.base,
          title: TEMP_USER.title,
          password: TEMP_USER.password,
        },
      },
    );
    expect(created.createUser.id).toBeTruthy();

    const requester = await gql<{ login: { accessToken: string } }>(
      null,
      LOGIN,
      { username: TEMP_USER.username, password: TEMP_USER.password },
    );
    const requesterToken = requester.login.accessToken;

    const a = await gql<{ createTicket: { id: string; ticketNumber: string } }>(
      requesterToken,
      `mutation ($input: CreateTicketInput!) { createTicket(input: $input) { id ticketNumber } }`,
      {
        input: {
          subject: SUBJECT_A,
          description: `${TOKEN} — temporary ticket filed by the search-results e2e requester.`,
          category: 'NETWORK_VPN',
          priority: 'HIGH',
          environment: 'REMOTE',
        },
      },
    );
    ticketA = a.createTicket;

    const b = await gql<{ createTicket: { id: string; ticketNumber: string } }>(
      adminToken,
      `mutation ($input: CreateTicketInput!) { createTicket(input: $input) { id ticketNumber } }`,
      {
        input: {
          subject: SUBJECT_B,
          description: `${TOKEN} — temporary ticket filed by the search-results e2e admin.`,
          category: 'ENTERPRISE_SAAS',
          priority: 'LOW',
          environment: 'PRODUCTION',
        },
      },
    );
    ticketB = b.createTicket;

    // A distinctive team so the synthetic team doc has something to say.
    await gql(
      adminToken,
      `mutation ($id: ID!, $input: UpdateTicketInput!) { updateTicket(id: $id, input: $input) { id } }`,
      { id: ticketB.id, input: { assignedTeam: TEAM } },
    );

    // indexDoc writes with refresh:false — a full reindex (bulk, refresh:true)
    // is what makes the probes (and their audit entries) searchable.
    const count = await gql<{ reindexSearch: number }>(adminToken, `mutation { reindexSearch }`);
    expect(count.reindexSearch).toBeGreaterThan(0);
  });

  test.afterAll(async () => {
    if (!adminToken) return;
    for (const t of [ticketA, ticketB]) {
      if (t) {
        await gql(adminToken, `mutation ($id: ID!) { deleteTicket(id: $id) }`, { id: t.id }).catch(
          () => undefined,
        );
      }
    }
    // The temp requester can only go after its ticket is gone (FK restricts).
    await deleteTempUser();
  });

  test('admin results are grouped by type and empty groups never render', async ({ page }) => {
    await signIn(page, ADMIN);

    await searchInput(page).fill(TOKEN);
    const box = listbox(page);
    await expect(box).toBeVisible({ timeout: 15_000 });

    const tickets = group(page, JA.groupTicket);
    await expect(tickets).toBeVisible();
    await expect(tickets.getByRole('option')).toHaveCount(2);
    await expect(tickets.getByRole('option').filter({ hasText: SUBJECT_A })).toHaveCount(1);
    await expect(tickets.getByRole('option').filter({ hasText: SUBJECT_B })).toHaveCount(1);

    // No hits of these types → the groups are absent, not empty shells.
    await expect(group(page, JA.groupUser)).toHaveCount(0);
    await expect(group(page, JA.groupTeam)).toHaveCount(0);
    await expect(group(page, JA.groupAudit)).toHaveCount(0);
    await expect(page.getByText(JA.keyboardHint)).toBeVisible();

    // A query that matches exactly one user doc renders only that group.
    await searchInput(page).fill(USER_QUERY);
    const users = group(page, JA.groupUser);
    await expect(users).toBeVisible({ timeout: 15_000 });
    await expect(users.getByRole('option')).toHaveCount(1);
    await expect(users.getByRole('option').first()).toContainText('System Admin');

    // Outside mousedown dismisses the panel (the account menu's V5-14
    // pattern). The header's left padding is inert at this viewport — the
    // mobile menu button is md:hidden and 1440px is desktop.
    await page.locator('header').first().click({ position: { x: 4, y: 4 } });
    await expect(listbox(page)).toHaveCount(0);
  });

  test('Escape closes, arrows move, Enter opens the selected ticket', async ({ page }) => {
    await signIn(page, ADMIN);
    const input = searchInput(page);

    await input.fill(TOKEN);
    await expect(listbox(page)).toBeVisible({ timeout: 15_000 });

    await input.press('Escape');
    await expect(listbox(page)).toHaveCount(0);
    await expect(input).toHaveAttribute('aria-expanded', 'false');

    await input.press('ArrowDown');
    await expect(listbox(page)).toBeVisible();
    await expect(input).toHaveAttribute('aria-activedescendant', 'itsm-search-results-opt-0');
    await expect(listbox(page).getByRole('option', { selected: true })).toHaveCount(1);

    await input.press('Enter');
    const drawer = page.locator('.fixed.inset-0');
    await expect(drawer).toBeVisible({ timeout: 10_000 });
    // Whichever of the two tickets ES ranked first, Enter opened that one.
    await expect(drawer).toContainText(new RegExp(`${SUBJECT_A}|${SUBJECT_B}`));
    await expect(listbox(page)).toHaveCount(0);
  });

  test('requester sees only their own tickets and never user or audit results', async ({
    page,
  }) => {
    await signIn(page, { username: TEMP_USER.username, password: TEMP_USER.password });

    // ES returns BOTH probe tickets for the token (type-scoped, not
    // row-scoped); the panel intersects with the caller's queue, so only
    // the requester's own ticket may render.
    await searchInput(page).fill(TOKEN);
    const box = listbox(page);
    await expect(box).toBeVisible({ timeout: 15_000 });
    const tickets = group(page, JA.groupTicket);
    await expect(tickets).toBeVisible();
    await expect(tickets.getByRole('option')).toHaveCount(1);
    await expect(tickets.getByRole('option').first()).toContainText(SUBJECT_A);
    await expect(box).not.toContainText(SUBJECT_B);

    // The query that showed ユーザー (and, for an admin, 活動履歴) groups to
    // the admin now yields the honest empty state: the server filtered the
    // doc types out, and the one ticket hit ES did return was row-filtered.
    await searchInput(page).fill(AUDIT_QUERY);
    await expect(page.getByText(JA.emptyFor(AUDIT_QUERY))).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(JA.emptyHint)).toBeVisible();
    await expect(listbox(page)).toHaveCount(0);
  });

  test('a team result routes to the queue with the team filter applied', async ({ page }) => {
    await signIn(page, ADMIN);

    await searchInput(page).fill('Quantum');
    const teams = group(page, JA.groupTeam);
    await expect(teams).toBeVisible({ timeout: 15_000 });
    await expect(teams.getByRole('option')).toHaveCount(1);
    await expect(teams.getByRole('option').first()).toContainText(TEAM);

    await teams.getByRole('option').first().click();

    // The panel closes, the query clears, and the queue re-filters.
    await expect(listbox(page)).toHaveCount(0);
    await expect(searchInput(page)).toHaveValue('');
    await expect(desktopBar(page).getByLabel(JA.labelTeam, { exact: true })).toHaveValue(TEAM);
    await expect(rowsWith(page, ticketB.ticketNumber)).toHaveCount(1);
    await expect(rowsWith(page, ticketA.ticketNumber)).toHaveCount(0);
  });

  test('a user result opens the Users view with that row highlighted', async ({ page }) => {
    await signIn(page, ADMIN);

    await searchInput(page).fill(USER_QUERY);
    const users = group(page, JA.groupUser);
    await expect(users.getByRole('option')).toHaveCount(1);
    await users.getByRole('option').first().click();

    // The panel closes and the Users view opens on the matched account —
    // the row only exists there, so its visibility proves the routing.
    await expect(listbox(page)).toHaveCount(0);
    const row = page.locator(`[data-user-id="${adminUserId}"]`);
    await expect(row).toBeVisible({ timeout: 10_000 });
    await expect(row).toContainText(ADMIN.username);

    // The highlight is asserted as the visible effect (a different computed
    // background from an unhighlighted row), not the class spelling — the
    // V5-19 lesson: assert the contract, not the implementation.
    const sibling = page
      .locator(`tr[data-user-id]:not([data-user-id="${adminUserId}"])`)
      .first();
    await expect(sibling).toBeVisible();
    const [rowBg, siblingBg] = await Promise.all([
      row.evaluate((el) => getComputedStyle(el).backgroundColor),
      sibling.evaluate((el) => getComputedStyle(el).backgroundColor),
    ]);
    expect(rowBg).not.toBe(siblingBg);
  });

  test.describe('English locale', () => {
    // Acceptance: the grouped UI works in both locales. The app picks its
    // language from the stored preference or `navigator.language`; a fresh
    // context with no stored preference follows the context locale.
    test.use({ locale: 'en-US' });

    test('the panel renders English labels and the English empty state', async ({ page }) => {
      await signIn(page, ADMIN);

      await searchInput(page).fill(TOKEN);
      const box = page.getByRole('listbox', { name: 'Search results' });
      await expect(box).toBeVisible({ timeout: 15_000 });
      const tickets = box.getByRole('group', { name: 'Tickets', exact: true });
      await expect(tickets).toBeVisible();
      await expect(tickets.getByRole('option')).toHaveCount(2);
      // Ticket-only query → no People group, same empty-group rule as JA.
      await expect(box.getByRole('group', { name: 'People', exact: true })).toHaveCount(0);
      await expect(page.getByText('↑↓ navigate · Enter open · Esc close')).toBeVisible();

      await searchInput(page).fill('zzqx-no-such-doc');
      await expect(
        page.getByText('No matches for "zzqx-no-such-doc"'),
      ).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText('Try a ticket number, name, or keyword.')).toBeVisible();
      await expect(box).toHaveCount(0);
    });
  });
});

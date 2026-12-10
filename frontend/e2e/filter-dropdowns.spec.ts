import { test, expect, type Page } from '@playwright/test';

/**
 * TODO_V5 #V5-16 — queue filter dropdowns.
 *
 * The free-text requester/asset boxes are gone: every enumerated field is a
 * labelled <select> whose options are the canonical constants unioned with
 * live values, free text stays only for ID/subject, and the status pills
 * moved into the same bar as an accessible button group. The base dropdown
 * is the end-to-end proof of the new `GqlUser.base` field: the option list
 * and the filtering both depend on the requester's base arriving through
 * the ticket query.
 *
 * The dev database holds no demo tickets (2026-12-09 wipe), so the spec
 * files its own tickets from two different requesters (a temp REQUESTER on
 * base CCTY and the admin) and deletes them in `afterAll`.
 *
 * The suite runs under `ja-JP` (playwright.config.ts), so every visible
 * string asserted here is the Japanese one.
 */

const API_URL = process.env.GRAPHQL_SCHEMA_URL ?? 'http://localhost:4000/graphql';
const ADMIN = { username: 'ad0000001', password: 'Passw0rd!' };

const TEMP_USER = {
  username: 'v516probe',
  email: 'v5-16-probe@acmecorp.example',
  password: 'Passw0rd!',
  base: 'CCTY',
  title: 'V5-16 Probe Dept',
};

const SUBJECT_A = 'V5-16 dropdown probe A';
const SUBJECT_B = 'V5-16 dropdown probe B';

/** Japanese labels the bar is asserted against (see locale files). */
const JA = {
  labelIdSubject: 'ID／件名',
  labelPriority: '優先度',
  labelCategory: 'カテゴリ',
  labelEnvironment: '環境',
  labelDepartment: '部門',
  labelTeam: 'チーム',
  labelAssignee: '担当者',
  labelBase: 'ベース',
  labelStatus: 'ステータス',
  clearFilters: '絞り込みをクリア',
  unassigned: '未割り当て',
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

/** The desktop filter bar (the mobile twin is hidden at the test viewport). */
function desktopBar(page: Page) {
  return page.locator('div.flex.flex-wrap.items-end.gap-2:visible');
}

function rowsWith(page: Page, text: string) {
  return page.locator('table tbody tr').filter({ hasText: text });
}

let adminToken: string;
let requesterToken: string;
let agentId: string;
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

test.describe('queue filter dropdowns', () => {
  test.beforeEach(async ({ page }) => {
    // Known trap (recorded under V5-19): the inline no-flash script sits
    // after the Google Fonts <link>, and a classic script blocks the parser
    // on preceding stylesheets — so on networks where fonts.googleapis.com
    // hangs (corporate proxy) every navigation stalls ~20s regardless of
    // waitUntil. Aborting the font hosts keeps the suite measuring the app;
    // the UI falls back to system fonts.
    await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
    await page.route('https://fonts.gstatic.com/**', (route) => route.abort());
  });

  test.beforeAll(async () => {
    const admin = await gql<{ login: { accessToken: string } }>(null, LOGIN, { ...ADMIN });
    adminToken = admin.login.accessToken;

    // Clean leftovers from a crashed run: tickets first (FK from users).
    const stale = await gql<{ tickets: { id: string; subject: string }[] }>(
      adminToken,
      `query { tickets { id subject } }`,
    );
    for (const t of stale.tickets.filter((t) => t.subject.startsWith('V5-16 dropdown probe'))) {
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
          name: 'V5-16 Probe Requester',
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
    requesterToken = requester.login.accessToken;

    const a = await gql<{ createTicket: { id: string; ticketNumber: string } }>(
      requesterToken,
      `mutation ($input: CreateTicketInput!) { createTicket(input: $input) { id ticketNumber } }`,
      {
        input: {
          subject: SUBJECT_A,
          description: 'Temporary ticket filed by the filter-dropdowns e2e requester.',
          category: 'NETWORK_VPN',
          priority: 'CRITICAL',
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
          description: 'Temporary ticket filed by the filter-dropdowns e2e admin.',
          category: 'ENTERPRISE_SAAS',
          priority: 'LOW',
          environment: 'PRODUCTION',
        },
      },
    );
    ticketB = b.createTicket;

    const agents = await gql<{ agents: { id: string }[] }>(adminToken, `query { agents { id } }`);
    agentId = agents.agents[0].id;
    await gql(
      adminToken,
      `mutation ($id: ID!, $input: UpdateTicketInput!) { updateTicket(id: $id, input: $input) { id } }`,
      { id: ticketB.id, input: { assigneeId: agentId } },
    );

    // The base dropdown is only discriminating if the two requesters differ.
    const accounts = await gql<{ users: { username: string; base: string | null }[] }>(
      adminToken,
      `query { users { username base } }`,
    );
    const adminBase = accounts.users.find((u) => u.username === ADMIN.username)?.base;
    expect(adminBase).not.toBe(TEMP_USER.base);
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

  test('the desktop bar offers a labelled dropdown per enumerated field', async ({ page }) => {
    await signIn(page, ADMIN);
    const bar = desktopBar(page);
    await expect(bar).toHaveCount(1);

    for (const label of [
      JA.labelIdSubject,
      JA.labelPriority,
      JA.labelCategory,
      JA.labelEnvironment,
      JA.labelDepartment,
      JA.labelTeam,
      JA.labelAssignee,
      JA.labelBase,
    ]) {
      await expect(bar.getByLabel(label, { exact: true })).toBeVisible();
    }

    // One free-text box (ID/subject) and seven dropdowns — the old
    // requester/asset text inputs are gone.
    await expect(bar.locator('input[type="text"]')).toHaveCount(1);
    await expect(bar.locator('select')).toHaveCount(7);

    // The status pills moved into the bar as an accessible group.
    const group = bar.getByRole('group', { name: JA.labelStatus, exact: true });
    await expect(group.getByRole('button')).toHaveCount(5);
    await expect(group.getByRole('button').first()).toHaveAttribute('aria-pressed', 'true');
  });

  test('dropdown filters narrow the queue and Clear restores it', async ({ page }) => {
    await signIn(page, ADMIN);
    const bar = desktopBar(page);
    const clear = bar.getByRole('button', { name: JA.clearFilters });

    const priority = bar.getByLabel(JA.labelPriority, { exact: true });
    await priority.selectOption('critical');
    await expect(priority).toHaveClass(/filter-select-active/);
    await expect(rowsWith(page, ticketA.ticketNumber)).toHaveCount(1);
    await expect(rowsWith(page, ticketB.ticketNumber)).toHaveCount(0);
    await expect(clear).toBeVisible();

    await clear.click();
    await expect(clear).toHaveCount(0);
    await expect(rowsWith(page, ticketA.ticketNumber)).toHaveCount(1);
    await expect(rowsWith(page, ticketB.ticketNumber)).toHaveCount(1);

    // The unassigned sentinel leads the assignee list with a localised label.
    const assignee = bar.getByLabel(JA.labelAssignee, { exact: true });
    await expect(assignee.locator('option', { hasText: JA.unassigned })).toHaveCount(1);
    await assignee.selectOption('unassigned');
    await expect(rowsWith(page, ticketA.ticketNumber)).toHaveCount(1);
    await expect(rowsWith(page, ticketB.ticketNumber)).toHaveCount(0);
    await clear.click();

    // Base filters on the requester's business unit: end-to-end proof that
    // GqlUser.base reaches the queue.
    await bar.getByLabel(JA.labelBase, { exact: true }).selectOption(TEMP_USER.base);
    await expect(rowsWith(page, ticketA.ticketNumber)).toHaveCount(1);
    await expect(rowsWith(page, ticketB.ticketNumber)).toHaveCount(0);
    await clear.click();

    // Departments come from the live requester roster.
    const department = bar.getByLabel(JA.labelDepartment, { exact: true });
    await expect(department.locator('option', { hasText: TEMP_USER.title })).toHaveCount(1);
    await department.selectOption(TEMP_USER.title);
    await expect(rowsWith(page, ticketA.ticketNumber)).toHaveCount(1);
    await expect(rowsWith(page, ticketB.ticketNumber)).toHaveCount(0);
    await clear.click();

    await expect(rowsWith(page, ticketA.ticketNumber)).toHaveCount(1);
    await expect(rowsWith(page, ticketB.ticketNumber)).toHaveCount(1);
  });

  test('the mobile layout renders the same bar stacked', async ({ page }) => {
    await signIn(page, ADMIN);
    await page.setViewportSize({ width: 375, height: 740 });

    const stacked = page.locator('div.md\\:hidden div.grid.grid-cols-2:visible');
    await expect(stacked).toHaveCount(1);
    await expect(stacked.locator('select')).toHaveCount(7);
    await expect(stacked.locator('input[type="text"]')).toHaveCount(1);
    await expect(stacked.getByRole('group', { name: JA.labelStatus, exact: true })).toBeVisible();
  });
});

import { test, expect, type Page } from '@playwright/test';

/**
 * TODO_V5 #V5-15 — role-aware workspace controls.
 *
 * A requester session must be able to *read* everything the service desk
 * files for them, but never be offered a write that the backend would 403:
 * the kanban shows no move chevrons and no quick-create rows, the drawer
 * renders properties as plain text/badges instead of controls, the internal
 * note tab and other agents' edit pencils are gone, and the queue offers no
 * bulk checkboxes. Admin/agent behaviour must be unchanged.
 *
 * The assigned half of the requester read scope ("filed by OR assigned to
 * me") is exercised through the API in beforeAll: no seeded ticket belongs
 * to a requester, so one is assigned from an admin session and restored
 * afterwards.
 *
 * The suite runs under `ja-JP` (playwright.config.ts), so every visible
 * string asserted here is the Japanese one — matching on English silently
 * times out instead of failing.
 */

const API_URL = process.env.GRAPHQL_SCHEMA_URL ?? 'http://localhost:4000/graphql';
const ADMIN = { username: 'ad0000001', password: 'Passw0rd!' };

/**
 * The seeded requester roster no longer exists in the dev database (the
 * 2026-12-09 demo-data wipe removed it), so the spec creates its own
 * requester through the admin API and deletes it in `afterAll` — the same
 * pattern the RBAC-gating verification used. The username is fixed so a
 * crashed run's leftover is cleaned up by the next run's beforeAll.
 */
const TEMP_REQUESTER = {
  username: 'e2e515req',
  email: 'v5-15-e2e@acmecorp.example',
  password: 'Passw0rd!',
};

/** Japanese labels the gating is asserted against (see locale files). */
const JA = {
  allTickets: '全チケット',
  kanban: 'かんばんボード',
  newTicket: '新規チケット',
  selectAll: 'すべて選択',
  moveLeft: '左へ移動',
  moveRight: '右へ移動',
  addToColumn: 'にチケットを追加',
  clickToEdit: 'クリックして編集',
  colOpen: '未対応',
  colResolved: '解決済み',
  addTag: 'タグを追加',
  addSubtask: 'サブタスクを追加',
  internalNoteTab: '内部エージェントメモ',
  editComment: 'コメントを編集',
  resolutionPlaceholder: '根本原因',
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
  login(username: $username, password: $password) { accessToken user { id } }
}`;

async function signIn(page: Page, creds: { username: string; password: string }) {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.removeItem('itsm.token'));
  await page.reload();
  await page.locator('#login-username').fill(creds.username);
  await page.locator('input[type="password"]').fill(creds.password);
  await page.locator('button[type="submit"]').first().click();
  await expect(page.locator('table tbody tr').first()).toBeVisible({ timeout: 30_000 });
}

/** Error-toned toasts: the surface a rejected write lands on. */
function errorToasts(page: Page) {
  return page.locator('.fixed.bottom-4.right-4 .border-red-200');
}

let adminToken: string;
let requesterId: string;
let targetTicket: { id: string; ticketNumber: string };

async function deleteTempRequester() {
  const existing = await gql<{ users: { id: string; username: string }[] }>(
    adminToken,
    `query { users { id username } }`,
  );
  const leftover = existing.users.find((u) => u.username === TEMP_REQUESTER.username);
  if (leftover) {
    await gql(adminToken, `mutation ($id: String!) { deleteUser(id: $id) }`, { id: leftover.id }).catch(
      () => undefined,
    );
  }
}

test.describe('role-aware workspace', () => {
  test.beforeAll(async () => {
    const admin = await gql<{ login: { accessToken: string } }>(null, LOGIN, { ...ADMIN });
    adminToken = admin.login.accessToken;

    await deleteTempRequester();
    const created = await gql<{ createUser: { id: string } }>(
      adminToken,
      `mutation ($input: CreateUserInput!) { createUser(input: $input) { id } }`,
      {
        input: {
          email: TEMP_REQUESTER.email,
          username: TEMP_REQUESTER.username,
          name: 'V5-15 E2E Requester',
          role: 'REQUESTER',
          password: TEMP_REQUESTER.password,
        },
      },
    );
    requesterId = created.createUser.id;

    // The dev database holds no demo tickets (2026-12-09 wipe), so the spec
    // files its own and deletes it in afterAll.
    const ticket = await gql<{ createTicket: { id: string; ticketNumber: string } }>(
      adminToken,
      `mutation ($input: CreateTicketInput!) { createTicket(input: $input) { id ticketNumber } }`,
      {
        input: {
          subject: 'V5-15 e2e scope probe',
          description: 'Temporary ticket created by the role-aware workspace e2e; deleted in afterAll.',
          category: 'ENDPOINT_HARDWARE',
          priority: 'MEDIUM',
          environment: 'PRODUCTION',
        },
      },
    );
    targetTicket = ticket.createTicket;

    await gql(
      adminToken,
      `mutation ($id: ID!, $input: UpdateTicketInput!) { updateTicket(id: $id, input: $input) { id } }`,
      { id: targetTicket.id, input: { assigneeId: requesterId } },
    );
  });

  test.afterAll(async () => {
    if (adminToken && targetTicket) {
      await gql(adminToken, `mutation ($id: ID!) { deleteTicket(id: $id) }`, { id: targetTicket.id }).catch(
        () => undefined,
      );
      // The assignee FK restricts, so the account can only go after the ticket.
      await deleteTempRequester();
    }
  });

  test('the assigned ticket reaches the requester queue (filed OR assigned scope)', async ({ page }) => {
    await signIn(page, TEMP_REQUESTER);
    await expect(
      page.locator('table tbody tr', { hasText: targetTicket.ticketNumber }).first(),
    ).toBeVisible({ timeout: 30_000 });
  });

  test('requester kanban is viewable and read-only', async ({ page }) => {
    await signIn(page, TEMP_REQUESTER);
    await page.locator('nav button, nav a').filter({ hasText: JA.kanban }).first().click();

    // Viewable: the column headers render.
    await expect(page.locator('span', { hasText: JA.colOpen }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('span', { hasText: JA.colResolved }).first()).toBeVisible();

    // Read-only: no move chevrons, no quick-create rows anywhere on the board.
    await expect(page.locator(`button[aria-label="${JA.moveLeft}"]`)).toHaveCount(0);
    await expect(page.locator(`button[aria-label="${JA.moveRight}"]`)).toHaveCount(0);
    await expect(page.locator(`input[placeholder*="${JA.addToColumn}"]`)).toHaveCount(0);
  });

  test('requester drawer opens read-only, without internal notes or other people\'s edits', async ({ page }) => {
    await signIn(page, TEMP_REQUESTER);
    await page.locator('nav button, nav a').filter({ hasText: JA.kanban }).first().click();
    await page.locator('.cursor-pointer.rounded-md.border').first().click();

    const drawer = page.locator('.fixed.inset-0');
    await expect(drawer).toBeVisible({ timeout: 10_000 });

    // Properties are presented, not offered: no selects, no inline-edit
    // buttons, no tag/subtask/resolution inputs.
    await expect(drawer.locator('select')).toHaveCount(0);
    await expect(drawer.locator(`[title="${JA.clickToEdit}…"]`)).toHaveCount(0);
    await expect(drawer.locator(`input[placeholder^="${JA.addTag}"]`)).toHaveCount(0);
    await expect(drawer.locator(`input[placeholder^="${JA.addSubtask}"]`)).toHaveCount(0);
    await expect(drawer.locator(`textarea[placeholder^="${JA.resolutionPlaceholder}"]`)).toHaveCount(0);

    // Service-desk coordination surfaces are gone entirely.
    await expect(page.locator(`button:has-text("${JA.internalNoteTab}")`)).toHaveCount(0);
    await expect(page.locator(`button[aria-label="${JA.editComment}"]`)).toHaveCount(0);

    // Nothing offered can fail: opening and reading the drawer raises no
    // error toast.
    await expect(errorToasts(page)).toHaveCount(0);
  });

  test('requester keeps the New Ticket entry point', async ({ page }) => {
    await signIn(page, TEMP_REQUESTER);
    await expect(page.locator(`button[aria-label="${JA.newTicket}"]`)).toBeVisible();
    await expect(errorToasts(page)).toHaveCount(0);
  });

  test('admin keeps every write control', async ({ page }) => {
    await signIn(page, ADMIN);

    // Queue: bulk-select column is back.
    await expect(page.locator(`input[aria-label="${JA.selectAll}"]`)).toBeVisible();

    // Kanban: move chevrons and quick-create rows per column.
    await page.locator('nav button, nav a').filter({ hasText: JA.kanban }).first().click();
    await expect(page.locator(`input[placeholder*="${JA.addToColumn}"]`)).toHaveCount(5, { timeout: 30_000 });
    expect(await page.locator(`button[aria-label="${JA.moveLeft}"], button[aria-label="${JA.moveRight}"]`).count()).toBeGreaterThan(0);

    // Drawer: field controls and inline editing are back.
    await page.locator('.cursor-pointer.rounded-md.border').first().click();
    const drawer = page.locator('.fixed.inset-0');
    await expect(drawer.locator('select').first()).toBeVisible({ timeout: 10_000 });
    await expect(drawer.locator(`[title="${JA.clickToEdit}…"]`).first()).toBeVisible();
    await expect(errorToasts(page)).toHaveCount(0);
  });
});

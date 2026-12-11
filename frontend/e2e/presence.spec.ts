import { test, expect, type Page, type BrowserContext } from '@playwright/test';

/**
 * TODO_V6 #V6-4 — presence across two real browser contexts.
 *
 * Acceptance pinned here:
 *  - two signed-in browsers see each other online within seconds: the admin
 *    session's User Management summary count rises the moment the agent's
 *    session connects, and the agent's row gains the online dot;
 *  - a closed tab goes offline within the heartbeat window: closing the
 *    agent's browser context removes its dot and drops the summary count
 *    back (the server reference-counts connections and releases on the ws
 *    close — the 45 s sweep is only the backstop for ungraceful deaths);
 *  - the drawer's assignee select marks the online agent (`● name` — native
 *    <option> cannot hold HTML), and the marker disappears with the session;
 *  - presence is not leaked to unauthenticated sockets: a raw
 *    graphql-transport-ws handshake without a token is closed 4403 before
 *    the ack, while the same probe WITH a token is acknowledged (positive
 *    control proving the 4403 is the auth gate, not a broken proxy).
 *
 * Requires the dev servers: backend :4000 (with V6-4) and the frontend on
 * the port given by APP_URL (the config default 5173 belongs to a different
 * project on this desktop — always run with APP_URL=http://localhost:5174/).
 */

const API_URL = process.env.GRAPHQL_SCHEMA_URL ?? 'http://localhost:4000/graphql';
const BASE_URL = process.env.APP_URL ?? 'http://localhost:5173/ticketing/';
const ADMIN = { username: 'ad0000001', password: 'Passw0rd!' };

const TEMP_AGENT = {
  username: 'e2e64agt',
  email: 'v6-4-e2e@acmecorp.example',
  password: 'Passw0rd!',
  name: 'V6-4 E2E Agent',
};

const SUBJECT = 'V6-4 presence e2e (throwaway)';

const JA = {
  usersNav: 'ユーザー管理',
  onlineBadge: /オンライン中:\s*(\d+)人/,
  onlineDot: 'オンライン',
  allTickets: '全チケット',
  assigneeLabel: '担当者',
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

const CREATE_TICKET = `mutation CreateTicket($input: CreateTicketInput!) {
  createTicket(input: $input) { id ticketNumber }
}`;

/** The Google Fonts CDN stalls navigations on this desktop (V5-19 trap). */
async function blockFonts(page: Page) {
  await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
  await page.route('https://fonts.gstatic.com/**', (route) => route.abort());
}

/** Sign in and wait until the workspace has mounted (session verified). */
async function signInWorkspace(page: Page, creds: { username: string; password: string }) {
  await blockFonts(page);
  await page.goto('/');
  await page.evaluate(() => window.localStorage.removeItem('itsm.token'));
  await page.reload();
  await page.locator('#login-username').fill(creds.username);
  await page.locator('input[type="password"]').fill(creds.password);
  await page.locator('button[type="submit"]').first().click();
  await expect(page.locator('nav').first()).toBeVisible({ timeout: 30_000 });
}

function drawer(page: Page) {
  return page.locator('.fixed.inset-0').first();
}

/** The User Management summary badge ("オンライン中: N人"); null while absent. */
function onlineBadge(page: Page) {
  return page.getByText(JA.onlineBadge);
}

async function badgeCount(page: Page): Promise<number | null> {
  const badge = onlineBadge(page);
  if ((await badge.count()) === 0) return null;
  const text = (await badge.first().textContent()) ?? '';
  const match = text.match(JA.onlineBadge);
  return match ? Number(match[1]) : null;
}

let adminToken: string;
let agentId: string;
let targetTicket: { id: string; ticketNumber: string };

async function deleteUserByUsername(username: string) {
  const existing = await gql<{ users: { id: string; username: string }[] }>(
    adminToken,
    `query { users { id username } }`,
  );
  const leftover = existing.users.find((u) => u.username === username);
  if (leftover) {
    await gql(adminToken, `mutation ($id: String!) { deleteUser(id: $id) }`, {
      id: leftover.id,
    }).catch(() => undefined);
  }
}

async function deleteThrowawayTicket() {
  const tickets = await gql<{ tickets: { id: string; subject: string }[] }>(
    adminToken,
    `query { tickets { id subject } }`,
  );
  for (const t of tickets.tickets.filter((x) => x.subject === SUBJECT)) {
    await gql(adminToken, `mutation ($id: ID!) { deleteTicket(id: $id) }`, { id: t.id }).catch(
      () => undefined,
    );
  }
}

test.describe.configure({ mode: 'serial', timeout: 150_000 });

test.describe('presence (V6-4)', () => {
  test.beforeAll(async () => {
    const admin = await gql<{ login: { accessToken: string } }>(null, LOGIN, {
      username: ADMIN.username,
      password: ADMIN.password,
    });
    adminToken = admin.login.accessToken;

    // Guard against the no-watch trap (backend `npm run dev` is ts-node
    // without --watch): a stale process without V6-4 would fail every test
    // with a confusing schema error instead of one clear message.
    await gql(adminToken, `query { usersOnline }`).catch((err) => {
      throw new Error(
        `The backend does not serve the usersOnline query — restart it with the V6-4 code. (${err.message})`,
      );
    });

    // Clean any leftover from a crashed run: the ticket first (the assignee
    // FK restricts), then the account.
    await deleteThrowawayTicket();
    await deleteUserByUsername(TEMP_AGENT.username);

    const created = await gql<{ createUser: { id: string } }>(
      adminToken,
      `mutation ($input: CreateUserInput!) { createUser(input: $input) { id } }`,
      {
        input: {
          email: TEMP_AGENT.email,
          username: TEMP_AGENT.username,
          name: TEMP_AGENT.name,
          role: 'AGENT',
          password: TEMP_AGENT.password,
        },
      },
    );
    agentId = created.createUser.id;

    const ticket = await gql<{ createTicket: { id: string; ticketNumber: string } }>(
      adminToken,
      CREATE_TICKET,
      {
        input: {
          subject: SUBJECT,
          description: 'Temporary ticket for the V6-4 presence e2e; deleted in afterAll.',
          category: 'ENDPOINT_HARDWARE',
          priority: 'MEDIUM',
          environment: 'PRODUCTION',
        },
      },
    );
    targetTicket = ticket.createTicket;
  });

  test.afterAll(async () => {
    if (!adminToken) return;
    await deleteThrowawayTicket();
    await deleteUserByUsername(TEMP_AGENT.username);
  });

  test('two browsers see each other online; the closed tab goes offline', async ({
    page,
    browser,
  }) => {
    // ---- Admin session: User Management ----
    await signInWorkspace(page, ADMIN);
    await page.locator('nav button, nav a').filter({ hasText: JA.usersNav }).first().click();

    // Baseline: wait for the user table, then for the badge, then give the
    // bootstrap's presence snapshot a beat to land — the badge can render
    // with the empty initial set before `refreshPresence` resolves, and the
    // delta below is only meaningful against the settled count.
    await expect(page.locator('tbody tr').first()).toBeVisible({ timeout: 30_000 });
    await expect
      .poll(() => badgeCount(page), { timeout: 20_000, message: 'online badge never rendered' })
      .not.toBeNull();
    await page.waitForTimeout(1200);
    const baseline = (await badgeCount(page)) as number;

    // ---- Agent session: second browser context ----
    const agentCtx: BrowserContext = await browser.newContext({
      baseURL: BASE_URL,
      locale: 'ja-JP',
      viewport: { width: 1440, height: 900 },
    });
    const agentPage = await agentCtx.newPage();

    // The agent's session connects its presence stream on bootstrap; the
    // admin's open User Management must reflect it within seconds.
    await signInWorkspace(agentPage, TEMP_AGENT);
    await expect
      .poll(() => badgeCount(page), { timeout: 20_000, message: 'admin badge never rose' })
      .toBe(baseline + 1);

    // The agent's row carries the online dot.
    const agentRow = page.locator(`[data-user-id="${agentId}"]`);
    await expect(agentRow).toBeVisible();
    await expect(
      agentRow.locator(`span[role="img"][aria-label="${JA.onlineDot}"]`),
    ).toBeVisible();

    // ---- Closing the agent's tab takes it offline ----
    // A graceful close fires the server's disconnect immediately (the 45 s
    // sweep is only the backstop for ungraceful deaths); the poll window is
    // generous because "within the heartbeat window" is the acceptance bar.
    await agentCtx.close();
    await expect
      .poll(() => badgeCount(page), { timeout: 30_000, message: 'badge never fell back' })
      .toBe(baseline);
    await expect(
      agentRow.locator(`span[role="img"][aria-label="${JA.onlineDot}"]`),
    ).toHaveCount(0);
  });

  test('the assignee select marks the online agent and drops the mark offline', async ({
    page,
    browser,
  }) => {
    // Its own test because the drawer's overlay covers the sidebar: mixing
    // it with the User Management test would mean navigating with a modal
    // open (and the badge unmounts once the view changes). The agent
    // connects first, so the admin's bootstrap snapshot (or a live
    // transition) has the agent in the set before the drawer opens.
    const agentCtx: BrowserContext = await browser.newContext({
      baseURL: BASE_URL,
      locale: 'ja-JP',
      viewport: { width: 1440, height: 900 },
    });
    const agentPage = await agentCtx.newPage();
    try {
      await signInWorkspace(agentPage, TEMP_AGENT);

      await signInWorkspace(page, ADMIN);
      await page.locator('nav button, nav a').filter({ hasText: JA.allTickets }).first().click();
      const ticketRow = page
        .locator('table tbody tr', { hasText: targetTicket.ticketNumber })
        .first();
      await expect(ticketRow).toBeVisible({ timeout: 30_000 });
      await ticketRow.click();
      const detailDrawer = drawer(page);
      await expect(detailDrawer).toBeVisible({ timeout: 10_000 });

      const assigneeSelect = detailDrawer
        .locator('select')
        .filter({ has: page.locator('option', { hasText: TEMP_AGENT.name }) })
        .first();
      await expect(assigneeSelect).toBeVisible();
      // Native <option> cannot hold HTML — the dot is a text prefix.
      await expect(
        assigneeSelect.locator('option', { hasText: TEMP_AGENT.name }),
      ).toHaveText(`● ${TEMP_AGENT.name}`, { timeout: 20_000 });

      // Closing the agent's tab drops the mark again.
      await agentCtx.close();
      await expect(
        assigneeSelect.locator('option', { hasText: TEMP_AGENT.name }),
      ).toHaveText(TEMP_AGENT.name, { timeout: 30_000 });
    } finally {
      await agentCtx.close().catch(() => undefined);
    }
  });

  test('presence is not leaked to unauthenticated sockets', async ({ page }) => {
    await signInWorkspace(page, ADMIN);

    // Two raw graphql-transport-ws handshakes from the app's own origin (so
    // they travel the same Vite proxy path the app uses):
    //  - no token: the server must close 4403 BEFORE any ack — an
    //    unauthenticated socket never reaches a resolver, so nothing can
    //    leak;
    //  - with the admin token (positive control): the socket is
    //    acknowledged, proving the 4403 above is the auth gate and not a
    //    broken proxy (the V6-2/V6-3 pattern).
    const probe = await page.evaluate(
      async (args: { token: string }) => {
        const url = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/graphql`;
        const attempt = (payload: Record<string, unknown>) =>
          new Promise<{ acked: boolean; closeCode: number | null }>((resolve) => {
            let acked = false;
            let settled = false;
            const ws = new WebSocket(url, 'graphql-transport-ws');
            const finish = (closeCode: number | null) => {
              if (settled) return;
              settled = true;
              resolve({ acked, closeCode });
            };
            ws.onopen = () => {
              ws.send(JSON.stringify({ type: 'connection_init', payload }));
            };
            ws.onmessage = (ev) => {
              let msg: { type?: string };
              try {
                msg = JSON.parse(String(ev.data));
              } catch {
                return;
              }
              if (msg.type === 'connection_ack') {
                acked = true;
                try {
                  ws.close();
                } catch {
                  /* already closed */
                }
              }
            };
            ws.onclose = (ev) => finish(ev.code);
            ws.onerror = () => undefined;
            setTimeout(() => finish(null), 10_000);
          });

        const unauth = await attempt({});
        const auth = await attempt({ authorization: `Bearer ${args.token}` });
        return { unauth, auth };
      },
      { token: adminToken },
    );

    // Unauthenticated: closed with the auth code, never acknowledged.
    expect(probe.unauth.acked, 'unauthenticated socket was acknowledged').toBe(false);
    expect(probe.unauth.closeCode, 'unauthenticated socket close code').toBe(4403);
    // Positive control: the same path with a token is acknowledged.
    expect(probe.auth.acked, 'authenticated socket was not acknowledged').toBe(true);
  });
});
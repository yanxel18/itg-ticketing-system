import { test, expect, type Page } from '@playwright/test';

/**
 * TODO_V6 #V6-3 — the in-app notification centre.
 *
 * Acceptance pinned here:
 *  - assignment while the recipient is online → instant toast + bell badge,
 *    and the panel row carries the type's icon, accent colour, unread
 *    styling and a localized relative time (all under ja-JP);
 *  - reload → the unread state persisted server-side comes back with the
 *    badge and the row;
 *  - mark-all-read clears the badge and the unread styling;
 *  - an out-of-scope requester is never notified — proven at three levels:
 *    protocol (a raw graphql-transport-ws socket with `connection_ack` as
 *    the positive control), application (no badge, no toast, empty panel)
 *    and server (the account's inbox holds no rows);
 *  - lazy loading: the bell panel previews 8 rows while 16 are unread, the
 *    history page fetches 15 per page and "Load more" appends exactly the
 *    remainder (then the button disappears — the cursor is exhausted).
 *
 * The trigger actions go through the real API — the same mutations the UI
 * calls — so every event travels the real pipeline: service → event bus →
 * graphql-ws → Vite proxy → store. Requires the dev servers: backend :4000
 * (with V6-3) and the frontend on the port given by APP_URL (the config
 * default 5173 belongs to a different project on this desktop — always run
 * with APP_URL=http://localhost:5174/).
 */

const API_URL = process.env.GRAPHQL_SCHEMA_URL ?? 'http://localhost:4000/graphql';
const ADMIN = { username: 'ad0000001', password: 'Passw0rd!' };

const TEMP_REQUESTER = {
  username: 'e2e63req',
  email: 'v6-3-e2e@acmecorp.example',
  password: 'Passw0rd!',
  name: 'V6-3 E2E Requester',
};
const OUT_REQUESTER = {
  username: 'e2e63out',
  email: 'v6-3-e2e-out@acmecorp.example',
  password: 'Passw0rd!',
  name: 'V6-3 Out-of-Scope Requester',
};
const PAGE_REQUESTER = {
  username: 'e2e63page',
  email: 'v6-3-e2e-page@acmecorp.example',
  password: 'Passw0rd!',
  name: 'V6-3 Pagination Requester',
};

const SUBJECT_PREFIX = 'V6-3 notifications e2e';
const LIVE_SUBJECT = `${SUBJECT_PREFIX} (throwaway)`;
const SCOPE_SUBJECT = `${SUBJECT_PREFIX} scope (throwaway)`;
const SEED_SUBJECT = `${SUBJECT_PREFIX} seed (throwaway)`;

/** Keep in sync with frontend/src/api/modules/notifications.ts. */
const PAGE_SIZE = 15;
/** Keep in sync with NotificationsBell.tsx. */
const PANEL_PREVIEW_SIZE = 8;
/** One beyond a full first page, so the pagination test exercises Load more
 *  exactly once (15 rendered, then 16, then the cursor is exhausted). */
const SEED_COUNT = 16;

const JA = {
  title: '通知',
  markAllRead: 'すべて既読にする',
  viewAll: 'すべて表示',
  empty: '新着通知はありません',
  loadMore: 'さらに読み込む',
  typeAssigned: '割り当てられました',
  toastAssignedSuffix: 'があなたに割り当てられました',
  unreadAria1: '通知（未読 1 件）',
  // formatRelativeTime → date-fns ja with suffix; any unit marker proves a
  // relative time rendered (rather than a raw ISO dump or an empty span).
  relativeTime: /(?:秒|分|時間|日|週|ヶ月|年)前|まもなく/,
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

const ASSIGN = `mutation Assign($id: ID!, $input: UpdateTicketInput!) {
  updateTicket(id: $id, input: $input) { id }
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

function toasts(page: Page) {
  return page.locator('.fixed.bottom-4.right-4');
}

function bell(page: Page) {
  // The only header button with aria-haspopup — the New Ticket button and
  // the mobile menu button do not carry it.
  return page.locator('header button[aria-haspopup="true"]');
}

function badge(page: Page) {
  return bell(page).locator('span.bg-red-500');
}

function panel(page: Page) {
  return page.getByRole('dialog', { name: JA.title });
}

let adminToken: string;
let outToken: string;
let requesterId: string;
let pageRequestId: string;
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

async function deleteThrowawayTickets() {
  const tickets = await gql<{ tickets: { id: string; subject: string }[] }>(
    adminToken,
    `query { tickets { id subject } }`,
  );
  for (const t of tickets.tickets.filter((x) => x.subject.startsWith(SUBJECT_PREFIX))) {
    await gql(adminToken, `mutation ($id: ID!) { deleteTicket(id: $id) }`, { id: t.id }).catch(
      () => undefined,
    );
  }
}

test.describe.configure({ mode: 'serial', timeout: 120_000 });

test.describe('in-app notifications (V6-3)', () => {
  test.beforeAll(async () => {
    const admin = await gql<{ login: { accessToken: string } }>(null, LOGIN, {
      username: ADMIN.username,
      password: ADMIN.password,
    });
    adminToken = admin.login.accessToken;

    // Guard against the no-watch trap (backend `npm run dev` is ts-node
    // without --watch): a stale process without V6-3 would fail every test
    // with a confusing schema error instead of one clear message.
    await gql(
      adminToken,
      `query { notifications(limit: 1) { unreadCount } }`,
    ).catch((err) => {
      throw new Error(
        `The backend does not serve the notifications query — restart it with the V6-3 code. (${err.message})`,
      );
    });

    // Clean any leftover from a crashed run: the tickets first (the assignee
    // FK restricts), then the accounts (their notification rows cascade).
    await deleteThrowawayTickets();
    await deleteUserByUsername(TEMP_REQUESTER.username);
    await deleteUserByUsername(OUT_REQUESTER.username);
    await deleteUserByUsername(PAGE_REQUESTER.username);

    const createdReq = await gql<{ createUser: { id: string } }>(
      adminToken,
      `mutation ($input: CreateUserInput!) { createUser(input: $input) { id } }`,
      {
        input: {
          email: TEMP_REQUESTER.email,
          username: TEMP_REQUESTER.username,
          name: TEMP_REQUESTER.name,
          role: 'REQUESTER',
          password: TEMP_REQUESTER.password,
        },
      },
    );
    requesterId = createdReq.createUser.id;

    await gql<{ createUser: { id: string } }>(
      adminToken,
      `mutation ($input: CreateUserInput!) { createUser(input: $input) { id } }`,
      {
        input: {
          email: OUT_REQUESTER.email,
          username: OUT_REQUESTER.username,
          name: OUT_REQUESTER.name,
          role: 'REQUESTER',
          password: OUT_REQUESTER.password,
        },
      },
    );

    // The out-of-scope session's token, obtained after its account exists.
    const out = await gql<{ login: { accessToken: string } }>(null, LOGIN, {
      username: OUT_REQUESTER.username,
      password: OUT_REQUESTER.password,
    });
    outToken = out.login.accessToken;

    const createdPage = await gql<{ createUser: { id: string } }>(
      adminToken,
      `mutation ($input: CreateUserInput!) { createUser(input: $input) { id } }`,
      {
        input: {
          email: PAGE_REQUESTER.email,
          username: PAGE_REQUESTER.username,
          name: PAGE_REQUESTER.name,
          role: 'REQUESTER',
          password: PAGE_REQUESTER.password,
        },
      },
    );
    pageRequestId = createdPage.createUser.id;

    // The live-assign target: filed unassigned so the assignment itself is
    // the event the first test watches arrive.
    const ticket = await gql<{ createTicket: { id: string; ticketNumber: string } }>(
      adminToken,
      CREATE_TICKET,
      {
        input: {
          subject: LIVE_SUBJECT,
          description: 'Temporary ticket for the V6-3 notifications e2e; deleted in afterAll.',
          category: 'ENDPOINT_HARDWARE',
          priority: 'MEDIUM',
          environment: 'PRODUCTION',
        },
      },
    );
    targetTicket = ticket.createTicket;

    // Seed the pagination account: one assignment per ticket, so the inbox
    // holds exactly SEED_COUNT rows (one beyond the first page).
    for (let i = 0; i < SEED_COUNT; i += 1) {
      const seed = await gql<{ createTicket: { id: string } }>(adminToken, CREATE_TICKET, {
        input: {
          subject: SEED_SUBJECT,
          description: `Seed ${i + 1}/${SEED_COUNT} for the V6-3 pagination e2e.`,
          category: 'ENDPOINT_HARDWARE',
          priority: 'MEDIUM',
          environment: 'PRODUCTION',
        },
      });
      await gql(adminToken, ASSIGN, {
        id: seed.createTicket.id,
        input: { assigneeId: pageRequestId },
      });
    }
  });

  test.afterAll(async () => {
    if (!adminToken) return;
    await deleteThrowawayTickets();
    await deleteUserByUsername(TEMP_REQUESTER.username);
    await deleteUserByUsername(OUT_REQUESTER.username);
    await deleteUserByUsername(PAGE_REQUESTER.username);
  });

  test('assignment while the requester is online pushes a toast, a badge and a styled panel row', async ({
    page,
  }) => {
    await signInWorkspace(page, TEMP_REQUESTER);

    // Baseline: fresh account — no badge, and an empty panel. Opening the
    // panel also proves the bootstrap notifications fetch has settled.
    await expect(badge(page)).toHaveCount(0);
    await bell(page).click();
    await expect(panel(page).getByText(JA.empty)).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Escape');
    await expect(panel(page)).toBeHidden();

    // Let the graphql-ws handshake settle (V6-2 precedent: 1.5 s).
    await page.waitForTimeout(1500);

    // Assign the throwaway ticket through the API — the same mutation the
    // drawer uses, so the event travels the real backend → WS pipeline.
    await gql(adminToken, ASSIGN, {
      id: targetTicket.id,
      input: { assigneeId: requesterId },
    });

    // Instant toast…
    await expect(toasts(page).getByText(JA.toastAssignedSuffix)).toBeVisible({
      timeout: 20_000,
    });
    // …and the badge, with the exact count (teeth: a duplicated push would
    // read 2, and a missing one would leave the trigger unlabelled).
    await expect(badge(page)).toHaveText('1');
    await expect(bell(page)).toHaveAttribute('aria-label', JA.unreadAria1);

    // The panel row carries the type's icon, accent colour, unread styling
    // and a localized relative time.
    await bell(page).click();
    await expect(panel(page)).toBeVisible();
    const row = panel(page).locator('button:has(svg)').first();
    await expect(row).toContainText(JA.typeAssigned);
    await expect(row).toContainText(targetTicket.ticketNumber);
    // Unread: tinted row + dot.
    await expect(row).toHaveClass(/bg-indigo-50/);
    await expect(row.locator('span.bg-indigo-500')).toHaveCount(1);
    // Icon wrapper: first span child, one svg, the TICKET_ASSIGNED accent.
    const iconWrap = row.locator('span').first();
    await expect(iconWrap.locator('svg')).toHaveCount(1);
    await expect(iconWrap).toHaveClass(/bg-violet-50/);
    // Relative time (ja) — a unit marker, never a raw timestamp.
    await expect(row).toContainText(JA.relativeTime);
    // No error toast from any of it.
    await expect(toasts(page).locator('.border-red-200')).toHaveCount(0);
  });

  test('the unread badge survives a reload', async ({ page }) => {
    await signInWorkspace(page, TEMP_REQUESTER);
    await expect(badge(page)).toHaveText('1', { timeout: 20_000 });

    await page.reload();
    await expect(page.locator('nav').first()).toBeVisible({ timeout: 30_000 });
    // The badge is rebuilt from the server's unreadCount, not from memory.
    await expect(badge(page)).toHaveText('1', { timeout: 20_000 });

    // The row itself survived too: still in the panel, still unread.
    await bell(page).click();
    await expect(panel(page).locator('button:has(svg)')).toHaveCount(1);
    await expect(panel(page).getByText(JA.typeAssigned)).toBeVisible();
    await expect(panel(page).locator('span.bg-indigo-500')).toHaveCount(1);
  });

  test('mark-all-read clears the badge and the unread styling', async ({ page }) => {
    await signInWorkspace(page, TEMP_REQUESTER);
    await expect(badge(page)).toHaveText('1', { timeout: 20_000 });

    await bell(page).click();
    const markAll = panel(page).getByRole('button', { name: JA.markAllRead });
    await expect(markAll).toBeVisible();
    await markAll.click();

    // Badge gone…
    await expect(badge(page)).toHaveCount(0, { timeout: 15_000 });
    // …the mark-all affordance unmounts with it (it renders only while
    // unread > 0), and the row loses its unread tint and dot.
    await expect(markAll).toHaveCount(0);
    await expect(panel(page).locator('span.bg-indigo-500')).toHaveCount(0);
    await expect(panel(page).locator('button:has(svg)').first()).not.toHaveClass(/bg-indigo-50/);
    await expect(toasts(page).locator('.border-red-200')).toHaveCount(0);
  });

  test('an out-of-scope requester is never notified', async ({ page }) => {
    await signInWorkspace(page, OUT_REQUESTER);
    await expect(badge(page)).toHaveCount(0);
    await bell(page).click();
    await expect(panel(page).getByText(JA.empty)).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Escape');
    await expect(panel(page)).toBeHidden();

    // Protocol-level probe: a raw graphql-transport-ws socket from this
    // session's own origin, authenticated as that session. `connection_ack`
    // is the positive control that the socket is live (V6-2 pattern).
    const probePromise = page.evaluate(
      async (args: { token: string; windowMs: number }) => {
        const url = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/graphql`;
        return new Promise<{
          acked: boolean;
          socketError: string | null;
          events: { notification: { id: string; type: string } }[];
        }>((resolve) => {
          const events: { notification: { id: string; type: string } }[] = [];
          let acked = false;
          let socketError: string | null = null;
          const ws = new WebSocket(url, 'graphql-transport-ws');
          ws.onopen = () => {
            ws.send(
              JSON.stringify({
                type: 'connection_init',
                payload: { authorization: `Bearer ${args.token}` },
              }),
            );
          };
          ws.onmessage = (ev) => {
            let msg: {
              type?: string;
              payload?: { userEvents?: { notification: { id: string; type: string } } };
            };
            try {
              msg = JSON.parse(String(ev.data));
            } catch {
              return;
            }
            if (msg.type === 'connection_ack') {
              acked = true;
              ws.send(
                JSON.stringify({
                  id: 'probe-1',
                  type: 'subscribe',
                  payload: {
                    query: 'subscription { userEvents { notification { id type ticketNumber } } }',
                  },
                }),
              );
            } else if (msg.type === 'next' && msg.payload?.userEvents) {
              events.push(msg.payload.userEvents);
            } else if (msg.type === 'error') {
              socketError = JSON.stringify(msg.payload ?? {});
            }
          };
          ws.onerror = () => {
            socketError = socketError ?? 'websocket error';
          };
          setTimeout(() => {
            try {
              ws.close();
            } catch {
              /* already closed */
            }
            resolve({ acked, socketError, events });
          }, args.windowMs);
        });
      },
      { token: outToken, windowMs: 12_000 },
    );
    // If the agent actions fail before this is awaited, closing the page
    // would reject the evaluate — mark it handled so that secondary error
    // never masks the real failure.
    probePromise.catch(() => undefined);

    // Let the handshake + subscribe settle, then fire two events that
    // involve this account in no way: a fresh ticket (the agent/admin pool
    // hears about those, never the actor) and its assignment to the other
    // requester.
    await page.waitForTimeout(1500);
    const scope = await gql<{ createTicket: { id: string; ticketNumber: string } }>(
      adminToken,
      CREATE_TICKET,
      {
        input: {
          subject: SCOPE_SUBJECT,
          description: 'Scope-probe ticket for the V6-3 e2e; deleted in afterAll.',
          category: 'ENDPOINT_HARDWARE',
          priority: 'MEDIUM',
          environment: 'PRODUCTION',
        },
      },
    );
    await gql(adminToken, ASSIGN, {
      id: scope.createTicket.id,
      input: { assigneeId: requesterId },
    });

    const probe = await probePromise;
    // Positive control: the socket was live through the proxy…
    expect(probe.acked, `websocket not acknowledged: ${probe.socketError ?? ''}`).toBe(true);
    expect(probe.socketError).toBeNull();
    // …and it received nothing at all — a notification is only ever the
    // recipient's business.
    expect(
      probe.events,
      `out-of-scope session received: ${JSON.stringify(probe.events)}`,
    ).toHaveLength(0);

    // Application level: still no badge, no toast, and the panel is still
    // empty after reopening it.
    await expect(badge(page)).toHaveCount(0);
    await expect(toasts(page).locator('.border-red-200')).toHaveCount(0);
    await bell(page).click();
    await expect(panel(page).getByText(JA.empty)).toBeVisible();
    await expect(panel(page).locator('button:has(svg)')).toHaveCount(0);

    // Server level: the account's inbox holds nothing whatsoever.
    const inbox = await gql<{
      notifications: { unreadCount: number; items: { id: string; type: string }[] };
    }>(outToken, `query { notifications(limit: 50) { unreadCount items { id type } } }`);
    expect(inbox.notifications.items).toHaveLength(0);
    expect(inbox.notifications.unreadCount).toBe(0);
  });

  test('the bell previews lazily and the history page paginates', async ({ page }) => {
    await signInWorkspace(page, PAGE_REQUESTER);

    // Badge = the seeded unread total; reaching it proves the bootstrap
    // fetch saw every seed row (they are created fire-and-forget in
    // beforeAll, so the count is the synchronisation point).
    await expect(badge(page)).toHaveText(String(SEED_COUNT), { timeout: 30_000 });

    // The panel only ever previews PANEL_PREVIEW_SIZE rows.
    await bell(page).click();
    await expect(panel(page).locator('button:has(svg)')).toHaveCount(PANEL_PREVIEW_SIZE);
    await panel(page).getByRole('button', { name: JA.viewAll }).click();

    // History page: the first server page, then one lazy page more.
    const rows = page.locator(`button:has-text("${JA.typeAssigned}")`);
    await expect(rows).toHaveCount(PAGE_SIZE, { timeout: 15_000 });
    const loadMore = page.getByRole('button', { name: JA.loadMore });
    await expect(loadMore).toBeVisible();
    await loadMore.click();
    await expect(rows).toHaveCount(SEED_COUNT, { timeout: 15_000 });
    // The cursor is exhausted — the button unmounts instead of erroring.
    await expect(loadMore).toHaveCount(0);
  });
});

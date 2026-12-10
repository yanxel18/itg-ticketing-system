import { test, expect, type Page, type BrowserContext } from '@playwright/test';

/**
 * TODO_V6 #V6-2 — live sync across two real browser contexts.
 *
 * The acceptance for V6-2: an agent posts an internal-vs-external comment
 * and moves the status while a requester has the same ticket's drawer open
 * — the requester's drawer must show the new public reply and the new status
 * WITHOUT a reload, the internal note must never reach them, and an
 * out-of-scope session must never see the event at all.
 *
 * Two sessions are used per test: the `page` fixture (requester /
 * out-of-scope observer) and a second context created from the `browser`
 * fixture (the agent). The agent's actions go through the real UI, so the
 * events travel the real path: backend → graphql-ws → Vite proxy → store
 * coalescer → targeted refetch → re-render.
 *
 * "Without a reload" is proven with a `window` marker set before the agent
 * acts: any reload wipes it, and the open drawer state (in-memory) would be
 * lost with it.
 *
 * The out-of-scope half asserts two independent negatives:
 *  1. a raw graphql-transport-ws socket opened from that session's own
 *     origin receives NO event for the ticket (protocol-level proof, with
 *     `connection_ack` as the positive control that the socket is live);
 *  2. the app issues no HTTP refetch (targeted or list) for the ticket
 *     (application-level proof — a leaked event would drive one).
 *
 * Runs under `ja-JP` (playwright.config.ts): every asserted string is the
 * Japanese one. Requires the dev servers: backend :4000 (V6-1+) and the
 * frontend on the port given by APP_URL (config default 5173 belongs to a
 * different project on this desktop — always run with
 * APP_URL=http://localhost:5174/).
 */

const API_URL = process.env.GRAPHQL_SCHEMA_URL ?? 'http://localhost:4000/graphql';
const BASE_URL = process.env.APP_URL ?? 'http://localhost:5173/ticketing/';
const ADMIN = { username: 'ad0000001', password: 'Passw0rd!' };

const TEMP_REQUESTER = {
  username: 'e2e62req',
  email: 'v6-2-e2e@acmecorp.example',
  password: 'Passw0rd!',
  name: 'V6-2 E2E Requester',
};
const OUT_REQUESTER = {
  username: 'e2e62out',
  email: 'v6-2-e2e-out@acmecorp.example',
  password: 'Passw0rd!',
  name: 'V6-2 Out-of-Scope Requester',
};

const PUBLIC_TEXT = `V6-2 live public reply ${Date.now()}`;
const INTERNAL_TEXT = `V6-2 live internal note ${Date.now()}`;
const OUT_TEXT = `V6-2 out-of-scope probe ${Date.now()}`;

const JA = {
  colOpen: '未対応',
  colInProgress: '対応中',
  statusLabel: 'ステータス',
  publicReplyTab: '公開返信',
  internalNoteTab: '内部エージェントメモ',
  sendReply: '起票者に返信を送信',
  saveNote: '内部メモを保存',
  replySentToast: '起票者に返信しました',
  noteSavedToast: '内部メモを保存しました',
  statusSetToast: 'ステータスを「対応中」に設定しました',
  queueEmpty: '現在の絞り込みに一致するチケットはありません。',
  resolutionPlaceholderPrefix: '根本原因',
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

function toasts(page: Page) {
  return page.locator('.fixed.bottom-4.right-4');
}

let adminToken: string;
let outToken: string;
let requesterId: string;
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

test.describe.configure({ mode: 'serial', timeout: 120_000 });

test.describe('live sync (V6-2)', () => {
  test.beforeAll(async () => {
    const admin = await gql<{ login: { accessToken: string } }>(null, LOGIN, {
      username: ADMIN.username,
      password: ADMIN.password,
    });
    adminToken = admin.login.accessToken;

    // Clean any leftover from a crashed run: the ticket first (the assignee
    // FK restricts), then both accounts.
    const leftovers = await gql<{ tickets: { id: string; subject: string }[] }>(
      adminToken,
      `query { tickets { id subject } }`,
    );
    for (const t of leftovers.tickets.filter((x) => x.subject === 'V6-2 live-sync e2e (throwaway)')) {
      await gql(adminToken, `mutation ($id: ID!) { deleteTicket(id: $id) }`, { id: t.id }).catch(
        () => undefined,
      );
    }
    await deleteUserByUsername(TEMP_REQUESTER.username);
    await deleteUserByUsername(OUT_REQUESTER.username);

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

    // The dev database holds no demo tickets (2026-12-09 wipe): file one and
    // assign it to the temp requester — the read scope is filed OR assigned,
    // so that puts it in their queue and drawer.
    const ticket = await gql<{ createTicket: { id: string; ticketNumber: string } }>(
      adminToken,
      `mutation ($input: CreateTicketInput!) { createTicket(input: $input) { id ticketNumber } }`,
      {
        input: {
          subject: 'V6-2 live-sync e2e (throwaway)',
          description: 'Temporary ticket for the V6-2 live-sync e2e; deleted in afterAll.',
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
      await gql(adminToken, `mutation ($id: ID!) { deleteTicket(id: $id) }`, {
        id: targetTicket.id,
      }).catch(() => undefined);
      await deleteUserByUsername(TEMP_REQUESTER.username);
      await deleteUserByUsername(OUT_REQUESTER.username);
    }
  });

  test('agent activity reaches the requester’s open drawer without a reload', async ({
    page,
    browser,
  }) => {
    // ---- Requester session: open the drawer and mark the page ----
    await signInWorkspace(page, TEMP_REQUESTER);
    const row = page.locator('table tbody tr', { hasText: targetTicket.ticketNumber }).first();
    await expect(row).toBeVisible({ timeout: 30_000 });
    await row.click();
    const reqDrawer = drawer(page);
    await expect(reqDrawer).toBeVisible({ timeout: 10_000 });

    // Baseline: 未対応 badge, nothing from the agent yet.
    await expect(
      reqDrawer.locator(`label:text-is("${JA.statusLabel}") + span`),
    ).toHaveText(JA.colOpen, { timeout: 10_000 });
    await expect(reqDrawer.getByText(PUBLIC_TEXT)).toHaveCount(0);
    await expect(reqDrawer.getByText(INTERNAL_TEXT)).toHaveCount(0);

    // The no-reload marker: a reload wipes `window`, and with it the open
    // drawer state (in-memory) — so its survival is the proof.
    await page.evaluate(() => {
      (window as unknown as { __v62NoReload?: string }).__v62NoReload = 'alive';
    });

    // ---- Agent session (second browser context) ----
    const agentCtx: BrowserContext = await browser.newContext({
      baseURL: BASE_URL,
      locale: 'ja-JP',
      viewport: { width: 1440, height: 900 },
    });
    const agentPage = await agentCtx.newPage();
    try {
      await signInWorkspace(agentPage, ADMIN);
      const agentRow = agentPage
        .locator('table tbody tr', { hasText: targetTicket.ticketNumber })
        .first();
      await expect(agentRow).toBeVisible({ timeout: 30_000 });
      await agentRow.click();
      const agentDrawer = drawer(agentPage);
      await expect(agentDrawer).toBeVisible({ timeout: 10_000 });

      const composer = agentDrawer
        .locator(`textarea:not([placeholder^="${JA.resolutionPlaceholderPrefix}"])`)
        .first();

      // Public reply.
      await composer.fill(PUBLIC_TEXT);
      await agentDrawer.getByRole('button', { name: JA.sendReply }).click();
      await expect(
        toasts(agentPage).getByText(JA.replySentToast),
      ).toBeVisible({ timeout: 10_000 });
      // The comment round-trips through the server before the next action.
      await expect(agentDrawer.getByText(PUBLIC_TEXT)).toBeVisible({ timeout: 15_000 });

      // Internal note (a different event type, same ticket).
      await agentDrawer.getByRole('button', { name: JA.internalNoteTab }).click();
      await composer.fill(INTERNAL_TEXT);
      await agentDrawer.getByRole('button', { name: JA.saveNote }).click();
      await expect(
        toasts(agentPage).getByText(JA.noteSavedToast),
      ).toBeVisible({ timeout: 10_000 });
      await expect(agentDrawer.getByText(INTERNAL_TEXT)).toBeVisible({ timeout: 15_000 });

      // Status move.
      const statusSelect = agentDrawer.locator(
        `label:text-is("${JA.statusLabel}") + select`,
      );
      await statusSelect.selectOption('in_progress');
      await expect(
        toasts(agentPage).getByText(JA.statusSetToast),
      ).toBeVisible({ timeout: 10_000 });
      await expect(statusSelect).toHaveValue('in_progress', { timeout: 15_000 });
    } finally {
      await agentCtx.close();
    }

    // ---- Requester's already-open drawer updates, in place ----
    // Public reply arrives…
    await expect(reqDrawer.getByText(PUBLIC_TEXT)).toBeVisible({ timeout: 20_000 });
    // …with the new status, as a read-only badge (never a select).
    await expect(
      reqDrawer.locator(`label:text-is("${JA.statusLabel}") + span`),
    ).toHaveText(JA.colInProgress, { timeout: 20_000 });
    await expect(reqDrawer.locator(`label:text-is("${JA.statusLabel}") + select`)).toHaveCount(0);
    // The internal note never reached them — the same refetch that carried
    // the public reply filtered it out server-side (V5-15 visibility).
    await expect(reqDrawer.getByText(INTERNAL_TEXT)).toHaveCount(0);

    // List surface too: the queue row behind the drawer shows the new status.
    await expect(row.getByText(JA.colInProgress)).toBeVisible({ timeout: 20_000 });

    // And the page never reloaded.
    const marker = await page.evaluate(
      () => (window as unknown as { __v62NoReload?: string }).__v62NoReload,
    );
    expect(marker).toBe('alive');
    await expect(toasts(page).locator('.border-red-200')).toHaveCount(0);
  });

  test('an out-of-scope session never sees the event', async ({ page, browser }) => {
    // Application-level monitor: every GraphQL POST this page makes.
    const posts: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().includes('/graphql')) {
        posts.push(req.postData() ?? '');
      }
    });

    await signInWorkspace(page, OUT_REQUESTER);
    // Bootstrap settled when the empty queue renders (no tickets are
    // assigned or filed to this account). Scoped to the table row: the same
    // string also exists in the hidden mobile copy, which would trip strict
    // mode on a bare getByText.
    await expect(page.locator('tbody tr', { hasText: JA.queueEmpty })).toBeVisible({
      timeout: 30_000,
    });
    const baseline = posts.length;

    // The agent gets ready first, so the probe window only has to cover the
    // mutation itself.
    const agentCtx: BrowserContext = await browser.newContext({
      baseURL: BASE_URL,
      locale: 'ja-JP',
      viewport: { width: 1440, height: 900 },
    });
    const agentPage = await agentCtx.newPage();
    try {
      await signInWorkspace(agentPage, ADMIN);
      const agentRow = agentPage
        .locator('table tbody tr', { hasText: targetTicket.ticketNumber })
        .first();
      await expect(agentRow).toBeVisible({ timeout: 30_000 });
      await agentRow.click();
      const agentDrawer = drawer(agentPage);
      await expect(agentDrawer).toBeVisible({ timeout: 10_000 });

      // Protocol-level probe: a raw graphql-transport-ws socket from the
      // out-of-scope session's own origin, authenticated as that session.
      const probePromise = page.evaluate(
        async (args: { token: string; ticketId: string; windowMs: number }) => {
          const url = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/graphql`;
          return new Promise<{
            acked: boolean;
            socketError: string | null;
            events: { type: string; ticketId: string }[];
          }>((resolve) => {
            const events: { type: string; ticketId: string }[] = [];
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
                payload?: { ticketEvents?: { type: string; ticketId: string } };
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
                      query: 'subscription { ticketEvents { type ticketId ticketNumber } }',
                    },
                  }),
                );
              } else if (msg.type === 'next' && msg.payload?.ticketEvents) {
                events.push(msg.payload.ticketEvents);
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
        { token: outToken, ticketId: targetTicket.id, windowMs: 10_000 },
      );
      // If an agent action fails before this is awaited, closing the page
      // would reject the evaluate — mark it handled so that secondary error
      // never masks the real failure.
      probePromise.catch(() => undefined);

      // Let the handshake + subscribe settle, then fire the event.
      await page.waitForTimeout(1500);
      const composer = agentDrawer
        .locator(`textarea:not([placeholder^="${JA.resolutionPlaceholderPrefix}"])`)
        .first();
      await composer.fill(OUT_TEXT);
      await agentDrawer.getByRole('button', { name: JA.sendReply }).click();
      await expect(
        toasts(agentPage).getByText(JA.replySentToast),
      ).toBeVisible({ timeout: 10_000 });
      await expect(agentDrawer.getByText(OUT_TEXT)).toBeVisible({ timeout: 15_000 });

      const probe = await probePromise;
      // Positive control: the socket was live through the proxy…
      expect(probe.acked, `websocket not acknowledged: ${probe.socketError ?? ''}`).toBe(true);
      expect(probe.socketError).toBeNull();
      // …and it received nothing for the out-of-scope ticket.
      const leaked = probe.events.filter((e) => e.ticketId === targetTicket.id);
      expect(leaked, `out-of-scope session received events: ${JSON.stringify(leaked)}`).toHaveLength(0);

      // Application level: no targeted refetch, no list refresh, nothing
      // carrying the ticket's server UUID after bootstrap.
      const newPosts = posts.slice(baseline);
      expect(
        newPosts.filter((b) => b.includes(targetTicket.id)),
        `out-of-scope page refetched the out-of-scope ticket: ${newPosts.join('\n')}`,
      ).toHaveLength(0);
      expect(newPosts.filter((b) => b.includes('"operationName":"Ticket"'))).toHaveLength(0);
      expect(newPosts.filter((b) => b.includes('"operationName":"Tickets"'))).toHaveLength(0);

      // And the text never appears in their UI.
      await expect(page.locator('body')).not.toContainText(OUT_TEXT);
    } finally {
      await agentCtx.close();
    }
  });
});

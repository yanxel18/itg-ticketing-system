import { test, expect, type Page, type WebSocketRoute } from '@playwright/test';

/**
 * TODO_V6 #V6-5 — reconnect & resilience, pinned against the real app.
 *
 * The acceptance: kill and restart the backend → connected clients recover
 * automatically and show current data; with WS blocked at the proxy the app
 * is fully usable with zero error noise. A real backend kill is not
 * reproducible inside a browser test, so the socket boundary is simulated
 * with Playwright's `routeWebSocket`:
 *
 *  - healthy gate: bridge the page's socket to the real server,
 *  - failing gate: close the handshake without connecting — exactly what a
 *    proxy that blocks upgrades (or a down backend) looks like to
 *    graphql-ws, which then retries on its tuned backoff.
 *
 * Test 1 runs the full outage story in one session: live delivery works
 * (positive control — a ticket filed through the API appears without a
 * reload), the sockets are then killed, a ticket filed during the outage
 * stays hidden (events are not replayed), the gate reopens and the client
 * recovers on its own — the reconciliation refetch surfaces the missed
 * ticket with no reload and no error noise.
 *
 * Test 2 pins the degraded contract: with the WebSocket unavailable from
 * the start, sign-in, the HTTP bootstrap and manual refresh all work, the
 * retry loop churns silently (bounded console, zero error toasts, zero
 * uncaught errors).
 *
 * Requires the dev servers: backend :4000 (V6-1+) and the frontend on the
 * port given by APP_URL (config default 5173 belongs to a different project
 * on this desktop — always run with APP_URL=http://localhost:5174/).
 */

const API_URL = process.env.GRAPHQL_SCHEMA_URL ?? 'http://localhost:4000/graphql';
const BASE_URL = process.env.APP_URL ?? 'http://localhost:5173/ticketing/';
const ADMIN = { username: 'ad0000001', password: 'Passw0rd!' };

/** Shared subject prefix — the fixture cleanup keys on it. */
const SUBJECT_PREFIX = 'V6-5 reconnect e2e';
const SUBJECT_A = `${SUBJECT_PREFIX} A ${Date.now()}`;
const SUBJECT_B = `${SUBJECT_PREFIX} B ${Date.now()}`;
const SUBJECT_C = `${SUBJECT_PREFIX} C ${Date.now()}`;

const LOGIN = `mutation Login($username: String!, $password: String!) {
  login(username: $username, password: $password) { accessToken user { id } }
}`;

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

/** Desktop queue rows only — the hidden mobile card list duplicates them. */
function rowWith(page: Page, subject: string) {
  return page.locator('table tbody tr', { hasText: subject });
}

/** Debug lines the realtime transport emitted (episode/reconnect logs). */
function trackRealtimeConsole(page: Page): string[] {
  const lines: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'debug' && msg.text().includes('[realtime]')) {
      lines.push(msg.text());
    }
  });
  return lines;
}

let adminToken: string;

async function createTicket(subject: string): Promise<{ id: string; ticketNumber: string }> {
  const res = await gql<{ createTicket: { id: string; ticketNumber: string } }>(
    adminToken,
    `mutation ($input: CreateTicketInput!) { createTicket(input: $input) { id ticketNumber } }`,
    {
      input: {
        subject,
        description: 'Temporary ticket for the V6-5 reconnect e2e; deleted in afterAll.',
        category: 'ENDPOINT_HARDWARE',
        priority: 'MEDIUM',
        environment: 'PRODUCTION',
      },
    },
  );
  return res.createTicket;
}

async function deleteFixtureTickets() {
  const res = await gql<{ tickets: { id: string; subject: string }[] }>(
    adminToken,
    `query { tickets { id subject } }`,
  );
  for (const t of res.tickets.filter((x) => x.subject.startsWith(SUBJECT_PREFIX))) {
    await gql(adminToken, `mutation ($id: ID!) { deleteTicket(id: $id) }`, { id: t.id }).catch(
      () => undefined,
    );
  }
}

test.describe.configure({ mode: 'serial', timeout: 150_000 });

test.describe('reconnect & resilience (V6-5)', () => {
  test.beforeAll(async () => {
    const admin = await gql<{ login: { accessToken: string } }>(null, LOGIN, {
      username: ADMIN.username,
      password: ADMIN.password,
    });
    adminToken = admin.login.accessToken;
    // Clean leftovers from a crashed run.
    await deleteFixtureTickets();
  });

  test.afterAll(async () => {
    if (adminToken) await deleteFixtureTickets();
  });

  test('an outage is silent; recovery reconciles missed changes without a reload', async ({
    page,
  }) => {
    const realtimeLines = trackRealtimeConsole(page);

    // Toggleable WebSocket gate on the app's only WS endpoint (the Vite HMR
    // socket lives at a different path and is untouched). Healthy: bridge to
    // the real server. Failing: close the handshake without connecting —
    // what a blocked upgrade looks like to graphql-ws.
    let wsFail = false;
    let attempts = 0;
    const liveRoutes: WebSocketRoute[] = [];
    // Resolves when the ticketEvents subscribe frame reaches the server —
    // the moment live delivery is guaranteed. The bridge forwards frames
    // manually (rather than relying on Playwright's transparent forwarding)
    // only so this handshake can be observed.
    let markTicketEventsReady: () => void = () => undefined;
    const ticketEventsReady = new Promise<void>((resolve) => {
      markTicketEventsReady = resolve;
    });
    await page.routeWebSocket((url) => url.pathname === '/graphql', (ws) => {
      attempts += 1;
      if (wsFail) {
        void ws.close().catch(() => undefined);
        return;
      }
      liveRoutes.push(ws);
      const server = ws.connectToServer();
      server.onMessage((message) => ws.send(message));
      ws.onMessage((message) => {
        if (
          typeof message === 'string' &&
          message.includes('"type":"subscribe"') &&
          message.includes('ticketEvents')
        ) {
          markTicketEventsReady();
        }
        server.send(message);
      });
    });

    await signInWorkspace(page, ADMIN);
    await page.evaluate(() => {
      (window as unknown as { __v65NoReload?: string }).__v65NoReload = 'alive';
    });

    // ---- Positive control: live delivery works before anything breaks. ----
    // Without this, "B appears after recovery" could pass on some unrelated
    // refresh instead of the reconnect reconciliation. The subscription must
    // be registered first, though: a ticket filed before the server holds
    // the subscription emits its `ticket.created` to nobody, and V6-5 has
    // no replay on the first connect — the event would be lost for good.
    await Promise.race([ticketEventsReady, page.waitForTimeout(20_000)]);
    await page.waitForTimeout(300); // let the server register the subscription
    await createTicket(SUBJECT_A);
    await expect(rowWith(page, SUBJECT_A)).toBeVisible({ timeout: 20_000 });

    // ---- Outage: kill the live sockets; every new attempt is refused. ----
    wsFail = true;
    for (const route of liveRoutes.splice(0)) {
      await route.close().catch(() => undefined);
    }
    // In-band proof the client considers itself disconnected: a retry must
    // actually reach the gate and be refused.
    const attemptsAtOutage = attempts;
    await expect
      .poll(() => attempts, { timeout: 20_000, intervals: [250] })
      .toBeGreaterThan(attemptsAtOutage);

    // ---- A change during the outage is not replayed. ----
    await createTicket(SUBJECT_B);
    // Well past any plausible stray delivery window: the sockets are
    // provably dead (refused above), so nothing can carry B in.
    await page.waitForTimeout(4000);
    await expect(rowWith(page, SUBJECT_B)).toHaveCount(0);
    // The pre-outage row is kept — an outage never blanks the queue.
    await expect(rowWith(page, SUBJECT_A)).toBeVisible();

    // ---- Recovery: reopen the gate; the client reconnects on its own. ----
    wsFail = false;
    // The tuned backoff may be mid-wait (up to ~30 s steady-state probe);
    // reconnect + reconcile debounce + refetch must all fit inside this.
    await expect(rowWith(page, SUBJECT_B)).toBeVisible({ timeout: 45_000 });
    await expect(rowWith(page, SUBJECT_A)).toBeVisible();

    // ---- The recovery was invisible and quiet. ----
    // A reload would wipe `window` — and with it the open state.
    const marker = await page.evaluate(
      () => (window as unknown as { __v65NoReload?: string }).__v65NoReload,
    );
    expect(marker).toBe('alive');
    await expect(toasts(page).locator('.border-red-200')).toHaveCount(0);
    // Console discipline: at most one episode line per stream for the
    // outage plus one reconnect line per stream — never per attempt.
    expect(realtimeLines.length).toBeLessThanOrEqual(8);
  });

  test('the app stays fully usable while the WebSocket is unavailable', async ({ page }) => {
    const realtimeLines = trackRealtimeConsole(page);
    const pageErrors: unknown[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // The gate refuses every WebSocket from the start — the "proxy blocks
    // upgrades" deployment. HTTP is untouched.
    let refused = 0;
    await page.routeWebSocket((url) => url.pathname === '/graphql', (ws) => {
      refused += 1;
      void ws.close().catch(() => undefined);
    });

    // A ticket filed through the API before sign-in: if the queue shows it,
    // the HTTP bootstrap works and nothing depends on the socket.
    await createTicket(SUBJECT_C);

    await signInWorkspace(page, ADMIN);
    await expect(rowWith(page, SUBJECT_C)).toBeVisible({ timeout: 30_000 });

    // Let the retry loop churn: within ~12 s every stream has made its
    // initial attempt plus at least one backoff retry.
    await page.waitForTimeout(12_000);
    expect(refused, 'the retry loop should keep probing').toBeGreaterThanOrEqual(3);

    // Zero error noise while degraded: no error toasts, no uncaught errors,
    // and at most one console line per stream (the episode log).
    await expect(toasts(page).locator('.border-red-200')).toHaveCount(0);
    expect(pageErrors).toHaveLength(0);
    expect(realtimeLines.length).toBeLessThanOrEqual(6);

    // The degraded contract: the app works exactly as before — a manual
    // refresh shows current data.
    await page.reload();
    await expect(rowWith(page, SUBJECT_C)).toBeVisible({ timeout: 30_000 });
    await expect(toasts(page).locator('.border-red-200')).toHaveCount(0);
  });
});

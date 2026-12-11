/**
 * Frontend changelog — surfaced in-app via the "Changelog" view and mirrored
 * in `frontend/CHANGELOG.md`. Every user-facing change is recorded here with a
 * date and release tag so users can see what changed and when.
 *
 * Agents: append a new entry at the TOP of CHANGELOG_ENTRIES for every change.
 */
export interface ChangelogEntry {
  /** Release tag, e.g. "v1.1.0" or "v2.0.0". */
  release: string;
  /** ISO date (YYYY-MM-DD) of the release. */
  date: string;
  title: string;
  /** Change categories: added / changed / fixed / security. */
  items: { type: 'added' | 'changed' | 'fixed' | 'security'; text: string }[];
}

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    release: 'v2.0.0-dev.46',
    date: '2026-12-11',
    title: 'Real-time now survives connection drops',
    items: [
      { type: 'added', text: 'If the live connection drops — a network blip, or the server being briefly restarted while you have the app open — it now reconnects on its own and quietly catches up on anything you missed: the ticket list, the notification bell and the online indicators refresh themselves within a few seconds of reconnecting, with no reload needed.' },
      { type: 'changed', text: 'When real-time is unavailable (for example a proxy that blocks the connection, or the server being down), the app stays fully usable exactly as before — sign in, refresh and every action work — with no error messages and no console noise. The retry loop stays silent while it probes, so a server restart is picked up automatically without you doing anything.' },
    ],
  },
  {
    release: 'v2.0.0-dev.45',
    date: '2026-12-11',
    title: 'The notification bell sits at the far top right',
    items: [
      { type: 'changed', text: 'The bell is now the last item in the header, at the far right corner next to the "New Ticket" button, and the header actions sit flush against the right edge — on wide screens they used to float mid-bar because of the search box width cap. The notifications panel still opens right-aligned under the bell.' },
    ],
  },
  {
    release: 'v2.0.0-dev.44',
    date: '2026-12-11',
    title: 'See who is online',
    items: [
      { type: 'added', text: 'User Management now shows who is online: a count of users online right now at the top of the page, and a green dot next to each online user. The assignee picker in the ticket view marks online agents with a dot too, so you can see at a glance who is around to pick up a ticket.' },
      { type: 'added', text: 'Presence updates on its own: when a colleague opens or closes the app, the dots and the count change within seconds — no reload needed. Several tabs of the same person count once, and if the live connection is unavailable nothing breaks: the indicators simply stay as they are, with no error messages.' },
    ],
  },
  {
    release: 'v2.0.0-dev.43',
    date: '2026-12-10',
    title: 'Notifications: a bell, a panel and a history page',
    items: [
      { type: 'added', text: 'A bell now sits at the top right of the header. It shows how many notifications you have not read, and clicking it opens a panel with the newest ones — each with its own icon and colour (assigned, replied, resolved, deleted and so on), who acted, the ticket number and how long ago. Unread rows are highlighted, and "Mark all read" clears them.' },
      { type: 'added', text: 'Notifications arrive in real time: when a ticket is assigned to you, someone replies, or a status changes, a pop-up appears right away while you are signed in. Everything is also stored on the server, so notifications you missed while away are waiting the next time you sign in. Clicking a notification opens the ticket and marks it read.' },
      { type: 'added', text: '"View all" opens the full history page, which loads older notifications in batches of fifteen with a Load more button — the whole history is never fetched at once. You are only told about things that concern you: your own actions never notify you, and internal agent notes never generate a notification.' },
    ],
  },
  {
    release: 'v2.0.0-dev.42',
    date: '2026-12-10',
    title: 'Tickets update themselves live',
    items: [
      { type: 'added', text: 'While you are signed in, tickets now update on their own: when an agent replies, changes a status, reassigns a ticket, or when a ticket is deleted, the panels you have open — the ticket detail view, the queue, the kanban board and the summary cards — refresh immediately, with no reload. This is the fix for the long-standing "the requester window goes stale until I refresh" problem.' },
      { type: 'changed', text: 'Live updates are always pulled fresh from the server rather than trusted from the event itself, so what you see is never stale, and a burst of changes at once results in a single refresh instead of many. If the live connection cannot be made, nothing changes for you — the app keeps working exactly as before with manual refresh, and no error messages appear.' },
    ],
  },
  {
    release: 'v2.0.0-dev.41',
    date: '2026-12-10',
    title: 'One search box, results grouped by what you can see',
    items: [
      { type: 'added', text: 'The search box at the top now shows a results panel as you type, with matches grouped by type: Tickets, People, Teams, and (for accounts that manage them) macros, routing rules and reference data. Each group only appears if your account is allowed to see it — the server decides what you may access, so a person without user-management rights simply never sees people or activity results.' },
      { type: 'added', text: 'Opening a result takes you straight there: a ticket opens its detail panel, a person opens their user row highlighted, a team opens the ticket queue filtered to that team, and an administrative entry opens the matching settings page. Arrow keys move through the list, Enter opens, Escape closes.' },
      { type: 'changed', text: "When the full-text search engine is unreachable, the panel stays out of the way and the queue's own filtering takes over — searching degrades instead of showing errors or claiming nothing matched." },
    ],
  },
  {
    release: 'v2.0.0-dev.40',
    date: '2026-12-10',
    title: 'The SLA at-risk horizon is one number for the whole team',
    items: [
      { type: 'changed', text: 'The at-risk minutes shown on the ticket queue are no longer a control you change in your own browser: the value is stored on the server and shared by every session, so the queue, the kanban board and the KPI bar always agree. The KPI card now shows it read-only, with a link that takes administrators to the editor.' },
      { type: 'changed', text: 'Administrators change the horizon under Settings → General. The card is only visible to accounts with the new system settings permission, and the saved value applies to everyone immediately — no reload needed on your side.' },
      { type: 'changed', text: 'Without a signed-in session (demo mode) the horizon still works locally, with the same sanity limits as before.' },
    ],
  },
  {
    release: 'v2.0.0-dev.39',
    date: '2026-12-10',
    title: 'The queue filters are dropdowns now',
    items: [
      { type: 'changed', text: "The ticket queue's filter bar was rebuilt: priority, category, environment, department, team, assignee and the requester's business unit are now dropdowns listing every valid choice (plus anything actually present on your tickets), instead of free-text boxes you had to remember spellings for. Free text remains for ID and subject, the status pills sit in the same bar, and a Clear filters button resets everything the moment you use any filter." },
      { type: 'changed', text: 'Searching people still works after the requester text box went away: the offline search fallback now matches requester names directly, and the full-text search index already covered them.' },
      { type: 'changed', text: 'On phones the filter controls stack in two columns with visible labels on every control, instead of a single cramped row.' },
    ],
  },
  {
    release: 'v2.0.0-dev.38',
    date: '2026-12-10',
    title: 'What you can do now matches your account',
    items: [
      { type: 'changed', text: 'The workspace now hides actions your account cannot perform instead of showing controls that fail: on the kanban board, moving cards and the quick-add rows disappear for sessions without ticket update rights; in the ticket drawer, fields your account may not change are shown as plain text and badges instead of dropdowns and edit buttons; and the queue only shows the bulk-select checkboxes when bulk tagging or bulk notes are available to you.' },
      { type: 'security', text: 'Internal (agent-only) notes are no longer included in ticket data sent to accounts that may not read them, and the internal-note tab only appears for sessions with that right. The edit pencil on a comment now appears only on comments you wrote.' },
      { type: 'changed', text: 'Tickets assigned to you now appear in your ticket views, not only tickets you filed — the kanban board and queue show everything related to your account, read-only where you cannot change it. The New Ticket button remains available to every account.' },
    ],
  },
  {
    release: 'v2.0.0-dev.37',
    date: '2026-12-10',
    title: 'Dark mode hover highlights fixed',
    items: [
      { type: 'fixed', text: 'In dark mode, hovering a sidebar item, a table row action or a secondary button used to flash a near-white highlight that swallowed the light-coloured text — on the account button at the bottom of the sidebar it became invisible. Hover highlights now use the darker surface colour from the dark theme. Light mode is unchanged.' },
    ],
  },
  {
    release: 'v2.0.0-dev.36',
    date: '2026-12-10',
    title: 'Your avatar is now the account menu',
    items: [
      { type: 'changed', text: 'Click the avatar at the bottom of the sidebar to open your account menu — it holds My Profile and Sign out, and works whether the sidebar is expanded, collapsed or open in the mobile drawer. It is fully usable from the keyboard: the arrow keys move between items and Escape closes the menu.' },
      { type: 'changed', text: 'The top bar now holds only the search box and the New Ticket button. Two demo-era controls were removed: the "Jump to" box (finding a ticket by number already works in search) and the "acting as" selector, which let you switch the displayed identity in your browser — with real accounts that was more confusing than useful.' },
    ],
  },
  {
    release: 'v2.0.0-dev.35',
    date: '2026-12-09',
    title: 'Usernames are required when creating an account',
    items: [
      { type: 'changed', text: 'When an administrator creates or edits a user, the Username field is now required and marked as such. You sign in with your username, so an account without one could never be used — the omission used to be accepted silently and only failed the first time that person tried to sign in. To remove someone from the system, deactivate their account rather than clearing the username.' },
      { type: 'added', text: 'A new "Your first steps" guide in the documentation covers where to sign in, the difference between your username and your email address, and how to file a ticket, for anyone using the system for the first time.' },
    ],
  },
  {
    release: 'v2.0.0-dev.34',
    date: '2026-12-09',
    title: 'Search respects your access',
    items: [
      { type: 'security', text: 'Global search results are now filtered on the server by what your account is allowed to see. Requester accounts no longer receive user or audit records in search results — only the tickets, teams, macros and reference labels they are entitled to view.' },
    ],
  },
  {
    release: 'v2.0.0-dev.30',
    date: '2026-12-09',
    title: 'Refresh flash fixed',
    items: [
      { type: 'fixed', text: 'Refreshing the page no longer flashes the full menu and ticket list before hiding what your account cannot access — a short "Restoring your session" screen now covers the moment before your permissions are confirmed, so you only ever see what you are entitled to.' },
    ],
  },
  {
    release: 'v2.0.0-dev.29',
    date: '2026-12-09',
    title: 'Username sign-in',
    items: [
      { type: 'changed', text: 'You now sign in with your username (e.g. ad0000001) instead of your email. Usernames are shown in Settings → User Management.' },
    ],
  },
  {
    release: 'v2.0.0-dev.28',
    date: '2026-12-09',
    title: 'Single create-ticket button',
    items: [
      { type: 'changed', text: 'The duplicate "+ Log Incident" button next to the page title is gone — the "New Ticket" button in the top bar is now the single way to create a ticket, on every screen.' },
    ],
  },
  {
    release: 'v2.0.0-dev.27',
    date: '2026-12-09',
    title: 'Role-based sidebar & bootstrap fix',
    items: [
      { type: 'fixed', text: 'Signing in as a Requester no longer shows "API bootstrap failed: Missing permissions: routing.read" — the app now skips the data fetches your account is not entitled to instead of failing the whole startup.' },
      { type: 'changed', text: 'The sidebar now only lists modules your account can use, based on the permissions the server sends at sign-in. Requesters see the ticket views, profile and changelog; admin modules appear only for accounts with the matching permission.' },
    ],
  },
  {
    release: 'v2.0.0-dev.26',
    date: '2026-12-09',
    title: 'Reference data fix',
    items: [
      { type: 'fixed', text: 'Settings → Reference Data no longer offers Edit or Archive on the built-in placeholder rows shown when the server returns no values for a list — saving one of those used to fail with "not found".' },
    ],
  },
  {
    release: 'v2.0.0-dev.25',
    date: '2026-12-09',
    title: 'Poppins UI font',
    items: [
      { type: 'changed', text: 'The interface now uses the Poppins typeface (weights 400 to 700), loaded from the Google Fonts CDN. Japanese text falls back to your system font, because Poppins does not include Japanese glyphs.' },
    ],
  },
  {
    release: 'v2.0.0-dev.24',
    date: '2026-12-09',
    title: 'Loading skeletons',
    items: [
      { type: 'added', text: 'The ticket queue, board and summary cards now show a placeholder outline while the first load is in progress, instead of an empty page.' },
      { type: 'added', text: 'A thin progress line runs across the top of the window whenever the app is waiting on the server.' },
      { type: 'fixed', text: 'Going back to a page you have already loaded keeps your list on screen — placeholders now appear only on the first load.' },
      { type: 'fixed', text: 'The "no matches" message no longer flashes alongside the placeholders while data loads.' },
      { type: 'changed', text: 'Placeholders hold their space so the page does not jump twice when the real content arrives, and they stay still if you have reduced motion turned on.' },
    ],
  },
  {
    release: 'v2.0.0-dev.23',
    date: '2026-12-09',
    title: 'Email outbox fix & consistent icons',
    items: [
      { type: 'fixed', text: 'The email Outbox now shows its messages — the request was being rejected before it ran, so the tab could only ever look empty.' },
      { type: 'fixed', text: 'Saving SMTP settings no longer fails on the port number.' },
      { type: 'changed', text: 'The internal-note padlock is now a proper icon matching the rest of the app, instead of an emoji that looked different on each platform.' },
    ],
  },
  {
    release: 'v2.0.0-dev.22',
    date: '2026-12-09',
    title: 'Japanese display fixes',
    items: [
      { type: 'fixed', text: 'Screen readers now read the Japanese interface with a Japanese voice — the page was still labelled as English after switching language, including for a preference saved from an earlier visit.' },
      { type: 'fixed', text: 'Long routing-rule categories on the Macros screen are fully readable; they used to be cut off with no way to see the rest and now wrap onto a second line.' },
      { type: 'added', text: 'An automated layout audit now checks every screen in Japanese, in both light and dark themes, to confirm translated labels fit their space.' },
    ],
  },
  {
    release: 'v2.0.0-dev.21',
    date: '2026-12-09',
    title: 'Consistent validation rules',
    items: [
      { type: 'changed', text: 'Sign-up and user forms now share one set of validation rules. The same checks were previously written more than once and had started to disagree between forms; the messages you see are unchanged and still shown in your language.' },
    ],
  },
  {
    release: 'v2.0.0-dev.20',
    date: '2026-12-08',
    title: 'API rate limiting',
    items: [
      { type: 'security', text: 'The API now rate-limits requests — a generous ceiling for ordinary use and a much tighter one for sign-in, protecting against brute-force attempts. The message you see is shown in your selected language.' },
    ],
  },
  {
    release: 'v2.0.0-dev.19',
    date: '2026-12-08',
    title: 'Security headers & analytics fixes',
    items: [
      { type: 'security', text: 'The API now sends standard security headers — framing denied, MIME sniffing blocked, referrers suppressed — and no longer advertises its framework.' },
      { type: 'fixed', text: 'Resolution statistics on the Analytics Dashboard no longer change when you switch between the 7/30/90-day range — they report all-time figures, as they should.' },
      { type: 'fixed', text: 'The dashboard can no longer briefly show stale ticket counts after a change made by another user.' },
    ],
  },
  {
    release: 'v2.0.0-dev.17',
    date: '2026-12-08',
    title: 'Elasticsearch full-text search',
    items: [
      { type: 'added', text: 'Global search now runs on Elasticsearch — finds tickets by description, tags, ticket number, people and teams, with relevance ranking and fuzzy matching.' },
      { type: 'added', text: 'Admins can rebuild the search index from Settings → General.' },
      { type: 'changed', text: 'If Elasticsearch is down, search silently falls back to the previous client-side filter.' },
    ],
  },
  {
    release: 'v2.0.0-dev.16',
    date: '2026-12-08',
    title: 'Reference Data CRUD',
    items: [
      { type: 'added', text: 'Settings → Reference Data is now editable for admins: add keys per kind, edit labels/sort order, and archive or restore values (soft delete).' },
      { type: 'added', text: 'New reference_values API — statuses, priorities, categories, and environments are stored server-side and shared across views.' },
      { type: 'changed', text: 'All reference-data UI strings and toasts are localized (English / Japanese).' },
    ],
  },
  {
    release: 'v2.0.0-dev.15',
    date: '2026-12-08',
    title: 'English / Japanese localization',
    items: [
      { type: 'added', text: 'Language switcher (EN / 日本語) in the sidebar — every view, toast, and API error message is translated; your choice is remembered.' },
      { type: 'added', text: 'Japanese demo ticket subjects and locale-aware relative timestamps (e.g. "2日前").' },
    ],
  },
  {
    release: 'v2.0.0-dev.14',
    date: '2026-12-08',
    title: 'Dark & light theme',
    items: [
      { type: 'added', text: 'Light / Dark / System theme switcher in the sidebar — defaults to the OS preference and persists your choice across sessions.' },
      { type: 'changed', text: 'Charts and status pills adapt to the active theme.' },
    ],
  },
  {
    release: 'v2.0.0-dev.13',
    date: '2026-12-08',
    title: 'Custom brand mark & favicon',
    items: [
      { type: 'added', text: 'New custom SVG logo (ticket + pulse mark) shown beside the system title in the sidebar and on the login screen; replaced the placeholder favicon.' },
    ],
  },
  {
    release: 'v2.0.0-dev.12',
    date: '2026-12-08',
    title: 'Analytics dashboard',
    items: [
      { type: 'added', text: 'New "Analytics Dashboard" page with recharts: KPI cards, created-vs-resolved trend, SLA-compliance gauge, status & priority donuts, resolution-time stats, category and per-agent workload charts. Selectable 7/30/90-day range.' },
    ],
  },
  {
    release: 'v2.0.0-dev.11',
    date: '2026-12-07',
    title: 'Settings page',
    items: [
      { type: 'added', text: 'New "Settings" page: system info, users & roles overview, per-user permission grants/revokes, reference data, routing/macro mirrors, and embedded email settings.' },
    ],
  },
  {
    release: 'v2.0.0-dev.10',
    date: '2026-12-07',
    title: 'Email notifications',
    items: [
      { type: 'added', text: 'New "Email Notifications" page: SMTP server settings, editable notification templates (ticket created / assigned / status change), and an outbox audit log.' },
      { type: 'changed', text: 'Ticket workflow events now send email notifications once an admin configures the SMTP server; until then emails are skipped.' },
    ],
  },
  {
    release: 'v2.0.0-dev.9',
    date: '2026-12-07',
    title: 'Under-the-hood tuning',
    items: [
      { type: 'changed', text: 'Faster ticket queue loading via a new database index; a full database review confirmed data integrity constraints and ruled out changes not needed at this scale.' },
    ],
  },
  {
    release: 'v2.0.0-dev.8',
    date: '2026-12-07',
    title: 'Sign-in required',
    items: [
      { type: 'changed', text: 'You must now sign in to use the app — the workspace (tickets, users, settings) is only shown to logged-in sessions.' },
      { type: 'changed', text: 'Signing out clears all data from the screen; nothing from your session remains visible.' },
    ],
  },
  {
    release: 'v2.0.0-dev.7',
    date: '2026-12-07',
    title: 'User profile & password change',
    items: [
      { type: 'added', text: 'New My Profile page (sidebar): see your account details (name, email, username, base, role, department).' },
      { type: 'added', text: 'Change your password from the profile page — requires your current password and a new one of at least 8 characters.' },
    ],
  },
  {
    release: 'v2.0.0-dev.6',
    date: '2026-12-07',
    title: 'User management',
    items: [
      { type: 'added', text: 'New User Management page (sidebar): view all accounts with username (GID), base, role, and status.' },
      { type: 'added', text: 'Admins can create users, edit accounts, reset passwords, deactivate/reactivate, and delete accounts — all saved to the database.' },
    ],
  },
  {
    release: 'v2.0.0-dev.5',
    date: '2026-12-07',
    title: 'Data persistence',
    items: [
      { type: 'changed', text: 'All changes (tickets, comments, subtasks, tags, macros, routing rules) are now saved to the database when connected — they survive refreshes and restarts.' },
      { type: 'fixed', text: 'Editing a server-backed ticket (e.g. status changes) no longer fails; tickets are addressed by their server id behind the scenes.' },
    ],
  },
  {
    release: 'v2.0.0-dev.4',
    date: '2026-12-07',
    title: 'Subpath deployment',
    items: [
      { type: 'added', text: 'The app is now served under /ticketing/ and the API under /ticketing-api/v1 — configurable per deployment via environment variables (Traefik-ready).' },
    ],
  },
  {
    release: 'v2.0.0-dev.3',
    date: '2026-12-06',
    title: 'Tailscale access & CLI-only run',
    items: [
      { type: 'added', text: 'The app is now reachable from any Tailscale device at http://<tailscale-ip>:5173 — the dev server listens on all interfaces.' },
      { type: 'added', text: 'One-command launcher (start-dev.cmd) starts the API and frontend directly — no docker compose needed for the app.' },
    ],
  },
  {
    release: 'v2.0.0-dev',
    date: '2026-12-06',
    title: 'Version 2 development kickoff',
    items: [
      { type: 'added', text: 'Changelog page so users can see each change with its date and release.' },
      { type: 'added', text: 'Per-project CHANGELOG.md files for frontend and backend.' },
      { type: 'added', text: 'Env-driven config: title, subtitle, API URL, and sign-in email are set per deployment via VITE_* variables.' },
      { type: 'changed', text: 'Test files moved to a top-level test/ folder mirroring the source hierarchy for easy discovery.' },
      { type: 'changed', text: 'Documented the mandatory per-task workflow (test → document → changelog → branch → PR → self-review → merge) in AGENTS.md.' },
      { type: 'fixed', text: 'Browser tab title no longer contains garbled characters.' },
    ],
  },
  {
    release: 'v1.1.0',
    date: '2026-12-06',
    title: 'Mobile responsiveness & queue polish',
    items: [
      { type: 'fixed', text: 'UI no longer breaks on mobile and small screens; layouts are fully dynamic.' },
      { type: 'added', text: 'Off-canvas mobile sidebar drawer with hamburger control and backdrop.' },
      { type: 'added', text: 'Mobile ticket card list with a unified filter bar above the desktop table.' },
      { type: 'changed', text: 'Stacked detail drawer, Kanban, and create-ticket modal adapt to narrow viewports.' },
    ],
  },
  {
    release: 'v1.0.0',
    date: '2026-12-06',
    title: 'Initial release',
    items: [
      { type: 'added', text: 'Full-stack ticketing system: React + Vite frontend, Node.js GraphQL backend, Prisma/PostgreSQL.' },
      { type: 'added', text: 'JWT auth, RBAC with 18 permission keys, macros, and routing rules.' },
      { type: 'added', text: 'Docker Compose stack (Postgres + API + nginx) with end-to-end verification.' },
    ],
  },
];
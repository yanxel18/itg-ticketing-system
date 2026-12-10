import { PrismaClient, Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { DEFAULT_TEMPLATES } from '../src/notifications/notifications.service';

/**
 * Password of the demo roster. Used only when SEED_DEMO_DATA=true — the
 * clean pilot profile never carries a built-in password (TODO_V5 V5-3).
 */
const DEMO_PASSWORD = 'Passw0rd!';

export interface SeedOptions {
  /** true = full demo roster (users, macros, routing rules, tickets). */
  demoData: boolean;
  /**
   * Bootstrap admin for a clean pilot DB. Consumed only when demoData is
   * false AND no ADMIN account exists yet; a password is required there.
   */
  admin?: { username: string; email: string; name: string; password: string };
}

/** Maps the seed's environment surface onto SeedOptions (documented in
 *  backend/.env.example); pure so tests can drive both profiles. */
export function optionsFromEnv(env: NodeJS.ProcessEnv = process.env): SeedOptions {
  return {
    demoData: env.SEED_DEMO_DATA === 'true',
    admin: {
      username: env.SEED_ADMIN_USERNAME?.trim() || 'admin',
      email: env.SEED_ADMIN_EMAIL?.trim() || 'admin@localhost',
      name: env.SEED_ADMIN_NAME?.trim() || 'System Administrator',
      password: env.SEED_ADMIN_PASSWORD ?? '',
    },
  };
}

export async function seedDatabase(prisma: PrismaClient, options: SeedOptions) {
  const demo = options.demoData;
  const users: Record<string, any> = {};

  // ---- Users (demo roster only: a clean pilot DB has no demo staff) ----
  if (demo) {
    const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);
    const usersData = [
      { email: 'admin@acmecorp.com', username: 'ad0000001', name: 'System Admin', title: 'IT Operations', base: 'JTY' as const, role: 'ADMIN' as const },
      { email: 'kenji@acmecorp.com', username: 'kt0191340', name: 'Kenji Takahashi', title: 'Principal SRE', base: 'JTY' as const, role: 'AGENT' as const },
      { email: 'elena@acmecorp.com', username: 'er0191341', name: 'Elena Rostova', title: 'IAM Lead', base: 'CGTY' as const, role: 'AGENT' as const },
      { email: 'marcus@acmecorp.com', username: 'mv0191342', name: 'Marcus Vance', title: 'SOC Tier 3 Analyst', base: 'KKTY' as const, role: 'AGENT' as const },
      { email: 'priya@acmecorp.com', username: 'pn0191343', name: 'Priya Nair', title: 'Network Engineer', base: 'MSTY' as const, role: 'AGENT' as const },
      { email: 'sarah@acmecorp.com', username: 'sj0191344', name: 'Sarah Jenkins', title: 'Service Desk Manager', base: 'CCTY' as const, role: 'AGENT' as const },
      { email: 'lena.fischer@acmecorp.com', username: 'lf0191345', name: 'Lena Fischer', title: 'Checkout Engineering', base: 'CGTY' as const, role: 'REQUESTER' as const },
      { email: 'tom.becker@acmecorp.com', username: 'tb0191346', name: 'Tom Becker', title: 'Finance ERP', base: 'MSTY' as const, role: 'REQUESTER' as const },
      { email: 'aisha.khan@acmecorp.com', username: 'ak0191347', name: 'Aisha Khan', title: 'People Ops', base: 'JTY' as const, role: 'REQUESTER' as const },
    ];

    for (const u of usersData) {
      const user = await prisma.user.upsert({
        where: { email: u.email },
        update: { username: u.username, base: u.base },
        create: { ...u, passwordHash: hash },
      });
      users[u.email] = user;
    }
  }

  // ---- Permissions catalog ----
  const permissionKeys = [
    'ticket.read', 'ticket.create', 'ticket.update', 'ticket.assign', 'ticket.delete',
    'ticket.bulkUpdate', 'comment.create', 'comment.editOwn', 'comment.editAny',
    'comment.deleteAny', 'comment.readInternal', 'subtask.manage', 'macro.read',
    'macro.manage', 'routing.read', 'routing.manage', 'user.manage', 'permission.manage',
    'audit.read', 'email.settingsManage', 'email.outboxRead', 'analytics.read',
    'reference.read', 'reference.manage', 'system.settingsManage',
  ];
  const permissions: Record<string, any> = {};
  for (const key of permissionKeys) {
    permissions[key] = await prisma.permission.upsert({
      where: { key },
      update: {},
      create: { key },
    });
  }

  // ---- Role baselines (also mirrored in code) ----
  const rolePermissions: Record<string, string[]> = {
    ADMIN: permissionKeys,
    AGENT: [
      'ticket.read', 'ticket.create', 'ticket.update', 'ticket.assign', 'ticket.bulkUpdate',
      'comment.create', 'comment.editOwn', 'comment.readInternal', 'subtask.manage',
      'macro.read', 'routing.read', 'audit.read', 'analytics.read', 'reference.read',
    ],
    REQUESTER: ['ticket.read', 'ticket.create', 'comment.create', 'comment.editOwn', 'macro.read', 'reference.read'],
  };
  for (const [role, keys] of Object.entries(rolePermissions)) {
    for (const key of keys) {
      await prisma.rolePermission.upsert({
        where: { role_permissionId: { role: role as any, permissionId: permissions[key].id } },
        update: {},
        create: { role: role as any, permissionId: permissions[key].id },
      });
    }
  }

  // ---- Bootstrap admin (clean pilot profile, TODO_V5 V5-3) ----
  // A fresh server must be sign-in-capable: create exactly one ADMIN when
  // none exists, from SEED_ADMIN_* env. Re-runs are no-ops and never reset
  // an existing admin's password.
  if (!demo) {
    const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } });
    if (adminCount === 0) {
      if (!options.admin?.password) {
        throw new Error(
          'Clean-profile seed requires SEED_ADMIN_PASSWORD: refusing to create the bootstrap admin with a built-in password. Set it in .env (or pass -e to the seed container), then re-run.',
        );
      }
      await prisma.user.create({
        data: {
          username: options.admin.username,
          email: options.admin.email,
          name: options.admin.name,
          role: 'ADMIN',
          passwordHash: bcrypt.hashSync(options.admin.password, 10),
        },
      });
      // eslint-disable-next-line no-console
      console.log(`Created bootstrap admin "${options.admin.username}" from SEED_ADMIN_* env.`);
    }
  }

  // ---- Macros (demo roster only) ----
  if (demo) {
    const macros = [
      {
        name: 'VPN Session Reset Guidance',
        shortcut: '/vpn-reset',
        body: 'Hi {{requester.name}}, please sign out of the GlobalProtect client, wait 30 seconds, then reconnect. If the issue persists, reply with the output of `gpui -s` and we will reset your session server-side.',
      },
      {
        name: 'Escalation to War Room',
        shortcut: '/escalate',
        body: 'Escalating {{ticket.id}} ({{ticket.subject}}) to the incident war room. Priority: {{ticket.priority}}. Assignee: {{agent.name}}. Bridge details will follow in the internal notes.',
      },
      {
        name: 'Request More Information',
        shortcut: '/need-info',
        body: 'Hi {{requester.name}}, could you provide the exact error message, the time it occurred, and a screenshot? This helps us reproduce the issue on {{ticket.id}}.',
      },
      {
        name: 'Resolution Summary',
        shortcut: '/resolve',
        body: 'Hi {{requester.name}}, we have resolved {{ticket.id}}. Summary: root cause identified, fix applied and verified. If anything looks off, reopen this ticket and reference {{agent.name}}.',
      },
    ];
    for (const m of macros) {
      await prisma.macro.upsert({
        where: { shortcut: m.shortcut },
        update: { name: m.name, body: m.body },
        create: m,
      });
    }
  }

  // ---- Routing rules (demo roster only: their assignees are demo agents) ----
  if (demo) {
    const routing = [
      { category: 'INFRASTRUCTURE_CLOUD' as const, team: 'Platform SRE', assignee: users['kenji@acmecorp.com'].id, slaMinutes: 60 },
      { category: 'IDENTITY_IAM' as const, team: 'IAM Operations', assignee: users['elena@acmecorp.com'].id, slaMinutes: 45 },
      { category: 'NETWORK_VPN' as const, team: 'Network Engineering', assignee: users['priya@acmecorp.com'].id, slaMinutes: 90 },
      { category: 'SECURITY_INCIDENT' as const, team: 'SOC Tier 3', assignee: users['marcus@acmecorp.com'].id, slaMinutes: 30 },
      { category: 'ENDPOINT_HARDWARE' as const, team: 'Endpoint Services', assignee: null, slaMinutes: 240 },
      { category: 'ENTERPRISE_SAAS' as const, team: 'Business Apps', assignee: null, slaMinutes: 480 },
    ];
    for (const r of routing) {
      await prisma.routingRule.upsert({
        where: { category: r.category },
        update: { team: r.team, assigneeId: r.assignee, slaMinutes: r.slaMinutes },
        create: {
          category: r.category,
          team: r.team,
          assigneeId: r.assignee,
          slaMinutes: r.slaMinutes,
        },
      });
    }
  }

  // ---- Tickets (demo roster only; the literal below is inert without it) ----
  const now = Date.now();
  const mins = (n: number) => new Date(now - n * 60_000);

  const ticketSeeds: Array<{
    number: string;
    subject: string;
    description: string;
    status: any;
    priority: any;
    category: any;
    environment: any;
    team: string;
    asset: string;
    slaTarget: number;
    slaRemaining: number;
    requester: string;
    assignee?: string;
    tags: string[];
    ageMinutes: number;
    resolutionNotes?: string;
    comments: Array<{ body: string; visibility: 'PUBLIC' | 'INTERNAL'; author: string; ageMinutes: number }>;
    subtasks: Array<{ title: string; completed: boolean; assignee?: string }>;
    audit: Array<{ action: string; actor: string; ageMinutes: number }>;
  }> = [
    {
      number: 'INC-4108',
      subject: 'Production Kubernetes Ingress 502 Bad Gateway on US-East Cluster',
      description: 'Customer-facing ingress on the us-east-1 EKS cluster is returning 502 for ~40% of requests since 09:12 UTC. Rollout of ingress-nginx 1.11.2 at 09:05 UTC is the prime suspect. Checkout flow degraded.',
      status: 'ESCALATED', priority: 'CRITICAL', category: 'INFRASTRUCTURE_CLOUD', environment: 'PRODUCTION',
      team: 'Platform SRE', asset: 'K8S-INGRESS-PROD-01', slaTarget: 60, slaRemaining: 12,
      requester: 'lena.fischer@acmecorp.com', assignee: 'kenji@acmecorp.com',
      tags: ['kubernetes', 'outage', 'p1'], ageMinutes: 60,
      comments: [
        { body: 'We have identified a bad ingress-nginx rollout and are rolling back now. Expect recovery within 15 minutes.', visibility: 'PUBLIC', author: 'kenji@acmecorp.com', ageMinutes: 38 },
        { body: 'WAR ROOM: 502s correlate with worker queue saturation on node group ng-apps. Suspect webhook timeout loop. Do NOT scale nodes until rollback verified.', visibility: 'INTERNAL', author: 'kenji@acmecorp.com', ageMinutes: 30 },
        { body: 'Error rate dropping on our dashboards — down from 40% to 11%. Still seeing intermittent failures on /api/checkout.', visibility: 'PUBLIC', author: 'lena.fischer@acmecorp.com', ageMinutes: 9 },
      ],
      subtasks: [
        { title: 'Roll back ingress-nginx to 1.10.4', completed: true, assignee: 'kenji@acmecorp.com' },
        { title: 'Capture controller logs before rollback', completed: true, assignee: 'kenji@acmecorp.com' },
        { title: 'Validate checkout flow end-to-end', completed: false, assignee: 'lena.fischer@acmecorp.com' },
      ],
      audit: [
        { action: 'Status changed Open → Escalated', actor: 'kenji@acmecorp.com', ageMinutes: 35 },
        { action: 'Assigned to Platform SRE, priority set to Critical', actor: 'kenji@acmecorp.com', ageMinutes: 50 },
        { action: 'Created ticket via Service Portal', actor: 'lena.fischer@acmecorp.com', ageMinutes: 60 },
      ],
    },
    {
      number: 'INC-4107',
      subject: 'Okta SSO SAML Assertion Failure Blocking Finance ERP Login',
      description: 'Finance team cannot log into the ERP via Okta SSO — SAML assertion invalid due to clock skew after IdP certificate rotation. ~35 users blocked.',
      status: 'IN_PROGRESS', priority: 'CRITICAL', category: 'IDENTITY_IAM', environment: 'PRODUCTION',
      team: 'IAM Operations', asset: 'IDP-OKTA-PROD', slaTarget: 45, slaRemaining: 24,
      requester: 'tom.becker@acmecorp.com', assignee: 'elena@acmecorp.com',
      tags: ['okta', 'sso', 'p1'], ageMinutes: 120,
      comments: [
        { body: 'Confirmed: IdP signing certificate rotated at 06:00 UTC but SP metadata not refreshed. Updating federation metadata now.', visibility: 'INTERNAL', author: 'elena@acmecorp.com', ageMinutes: 80 },
        { body: 'We are rotating the service provider metadata cache. Please retry login in ~20 minutes.', visibility: 'PUBLIC', author: 'elena@acmecorp.com', ageMinutes: 70 },
      ],
      subtasks: [
        { title: 'Refresh SP metadata in ERP', completed: true, assignee: 'elena@acmecorp.com' },
        { title: 'Verify login for 5 affected users', completed: false, assignee: 'tom.becker@acmecorp.com' },
      ],
      audit: [
        { action: 'Status changed Open → In Progress', actor: 'elena@acmecorp.com', ageMinutes: 90 },
        { action: 'Created ticket via Service Portal', actor: 'tom.becker@acmecorp.com', ageMinutes: 120 },
      ],
    },
    {
      number: 'INC-4106',
      subject: 'Tokyo & Frankfurt Split-Tunnel VPN Packet Loss > 18%',
      description: 'Remote users in Tokyo and Frankfurt report >18% packet loss on split-tunnel VPN. Voice quality degraded on Teams calls.',
      status: 'OPEN', priority: 'HIGH', category: 'NETWORK_VPN', environment: 'REMOTE',
      team: 'Network Engineering', asset: 'FW-EDGE-TYO-02', slaTarget: 90, slaRemaining: 55,
      requester: 'aisha.khan@acmecorp.com',
      tags: ['vpn', 'packet-loss'], ageMinutes: 45,
      comments: [
        { body: 'Seeing elevated CRC errors on the Tokyo edge uplink. Opening ticket with carrier.', visibility: 'INTERNAL', author: 'sarah@acmecorp.com', ageMinutes: 20 },
      ],
      subtasks: [],
      audit: [{ action: 'Created ticket via Service Portal', actor: 'aisha.khan@acmecorp.com', ageMinutes: 45 }],
    },
    {
      number: 'INC-4105',
      subject: 'Suspicious PowerShell Execution Alert on HR Workstation',
      description: 'EDR flagged encoded PowerShell execution (download cradle) on an HR workstation. Host isolated automatically. Possible phishing payload.',
      status: 'IN_PROGRESS', priority: 'HIGH', category: 'SECURITY_INCIDENT', environment: 'CORPORATE_HQ',
      team: 'SOC Tier 3', asset: 'WKS-HR-8841', slaTarget: 30, slaRemaining: 95,
      requester: 'aisha.khan@acmecorp.com', assignee: 'marcus@acmecorp.com',
      tags: ['security', 'edr', 'phishing'], ageMinutes: 200,
      comments: [
        { body: 'Host isolated. Extracting memory image and persistence artifacts. No lateral movement detected yet.', visibility: 'INTERNAL', author: 'marcus@acmecorp.com', ageMinutes: 150 },
        { body: 'Your workstation has been isolated as a precaution while we investigate. Please do not reconnect it to the network.', visibility: 'PUBLIC', author: 'marcus@acmecorp.com', ageMinutes: 140 },
      ],
      subtasks: [
        { title: 'Capture forensic image', completed: true, assignee: 'marcus@acmecorp.com' },
        { title: 'Check for lateral movement', completed: false, assignee: 'marcus@acmecorp.com' },
        { title: 'User interview', completed: false, assignee: 'aisha.khan@acmecorp.com' },
      ],
      audit: [
        { action: 'Status changed Open → In Progress', actor: 'marcus@acmecorp.com', ageMinutes: 160 },
        { action: 'Created ticket via EDR auto-triage', actor: 'marcus@acmecorp.com', ageMinutes: 200 },
      ],
    },
    {
      number: 'INC-4104',
      subject: 'MacBook Pro M3 Max Kernel Panic After macOS Endpoint Agent Update',
      description: 'Multiple engineering MacBooks kernel-panicking on boot after the 14.5 endpoint agent update. Boot loop on at least 6 devices.',
      status: 'PENDING_CUSTOMER', priority: 'HIGH', category: 'ENDPOINT_HARDWARE', environment: 'CORPORATE_HQ',
      team: 'Endpoint Services', asset: 'MBP-ENG-309', slaTarget: 240, slaRemaining: 210,
      requester: 'lena.fischer@acmecorp.com',
      tags: ['macos', 'kernel-panic'], ageMinutes: 300,
      comments: [
        { body: 'Reproducible on 14.5 agent build 2211. Engineering is building a hotfix; meanwhile booting with the agent disabled works.', visibility: 'PUBLIC', author: 'sarah@acmecorp.com', ageMinutes: 220 },
      ],
      subtasks: [
        { title: 'Collect panic logs from affected devices', completed: true, assignee: 'sarah@acmecorp.com' },
      ],
      audit: [
        { action: 'Status changed In Progress → Pending Customer', actor: 'sarah@acmecorp.com', ageMinutes: 210 },
        { action: 'Created ticket via Service Portal', actor: 'lena.fischer@acmecorp.com', ageMinutes: 300 },
      ],
    },
    {
      number: 'INC-4103',
      subject: 'Salesforce API Rate Limit Exceeded During Nightly Data Warehouse Sync',
      description: 'Nightly ETL sync to the data warehouse fails with Salesforce API rate limit errors. Sync window compressed; downstream reports delayed.',
      status: 'OPEN', priority: 'MEDIUM', category: 'ENTERPRISE_SAAS', environment: 'STAGING',
      team: 'Business Apps', asset: 'ETL-SNOWFLAKE-01', slaTarget: 480, slaRemaining: 320,
      requester: 'tom.becker@acmecorp.com',
      tags: ['salesforce', 'etl'], ageMinutes: 400,
      comments: [],
      subtasks: [],
      audit: [{ action: 'Created ticket via Service Portal', actor: 'tom.becker@acmecorp.com', ageMinutes: 400 }],
    },
    {
      number: 'INC-4102',
      subject: 'Provision Read-Only Staging Database Replica for Q4 Audit Team',
      description: 'Request to provision a read-only replica of the production reporting database for the Q4 external audit team, with masked PII.',
      status: 'OPEN', priority: 'LOW', category: 'INFRASTRUCTURE_CLOUD', environment: 'STAGING',
      team: 'Platform SRE', asset: 'PG-STG-REPLICA-04', slaTarget: 480, slaRemaining: 260,
      requester: 'tom.becker@acmecorp.com',
      tags: ['database', 'audit'], ageMinutes: 500,
      comments: [],
      subtasks: [
        { title: 'Prepare masking script', completed: false, assignee: 'kenji@acmecorp.com' },
      ],
      audit: [{ action: 'Created ticket via Service Portal', actor: 'tom.becker@acmecorp.com', ageMinutes: 500 }],
    },
    {
      number: 'INC-4101',
      subject: 'Core Switch Port Flapping in Building B Server Room',
      description: 'Port Gi1/0/24 on the Building B core switch flapping every ~90 seconds. Connected uplink to the server room Top-of-Rack switch is unstable.',
      status: 'ESCALATED', priority: 'HIGH', category: 'NETWORK_VPN', environment: 'CORPORATE_HQ',
      team: 'Network Engineering', asset: 'SW-CORE-BLDGB-01', slaTarget: 90, slaRemaining: -15,
      requester: 'aisha.khan@acmecorp.com', assignee: 'priya@acmecorp.com',
      tags: ['network', 'hardware', 'sla-breach'], ageMinutes: 600,
      comments: [
        { body: 'Suspect faulty SFP+ transceiver. Replacement part in stock; swap scheduled for this afternoon.', visibility: 'INTERNAL', author: 'priya@acmecorp.com', ageMinutes: 300 },
      ],
      subtasks: [
        { title: 'Swap SFP+ transceiver', completed: false, assignee: 'priya@acmecorp.com' },
      ],
      audit: [
        { action: 'Status changed Open → Escalated', actor: 'priya@acmecorp.com', ageMinutes: 280 },
        { action: 'Created ticket via NOC monitoring', actor: 'priya@acmecorp.com', ageMinutes: 600 },
      ],
    },
    {
      number: 'INC-4100',
      subject: 'Automated Certificate Renewal Failed for Internal Wiki',
      description: 'ACME-Let\'s-Encrypt style renewal job failed for wiki.acmecorp.internal — challenge validation failing due to DNS propagation delay.',
      status: 'RESOLVED', priority: 'MEDIUM', category: 'INFRASTRUCTURE_CLOUD', environment: 'PRODUCTION',
      team: 'Platform SRE', asset: 'CERT-MGR-01', slaTarget: 60, slaRemaining: 15,
      requester: 'lena.fischer@acmecorp.com', assignee: 'kenji@acmecorp.com',
      tags: ['certificate', 'tls'], ageMinutes: 1500,
      resolutionNotes: 'Root cause: DNS-01 challenge zone not delegated to the automation account. Fixed delegation, re-ran renewal, certificate valid for 90 days. Added alerting on renewal failures.',
      comments: [
        { body: 'Renewal succeeded after fixing the DNS delegation. Wiki is serving a valid certificate.', visibility: 'PUBLIC', author: 'kenji@acmecorp.com', ageMinutes: 1200 },
      ],
      subtasks: [
        { title: 'Fix DNS delegation', completed: true, assignee: 'kenji@acmecorp.com' },
        { title: 'Re-run renewal job', completed: true, assignee: 'kenji@acmecorp.com' },
      ],
      audit: [
        { action: 'Status changed In Progress → Resolved', actor: 'kenji@acmecorp.com', ageMinutes: 1190 },
        { action: 'Created ticket via Service Portal', actor: 'lena.fischer@acmecorp.com', ageMinutes: 1500 },
      ],
    },
    {
      number: 'INC-4099',
      subject: 'New Hire Laptop Setup Request — People Ops Coordinator',
      description: 'Standard laptop setup for a new People Ops hire starting Monday: MacBook Pro, endpoint agent, VPN profile, email signature.',
      status: 'CLOSED', priority: 'LOW', category: 'ENDPOINT_HARDWARE', environment: 'REMOTE',
      team: 'Endpoint Services', asset: 'MBP-OPS-112', slaTarget: 480, slaRemaining: 300,
      requester: 'aisha.khan@acmecorp.com', assignee: 'sarah@acmecorp.com',
      tags: ['onboarding'], ageMinutes: 2880,
      resolutionNotes: 'Laptop imaged, enrolled in MDM, VPN profile pushed, and delivered to the new hire. Closed after confirmation.',
      comments: [
        { body: 'Device delivered and enrolled. Closing this ticket.', visibility: 'PUBLIC', author: 'sarah@acmecorp.com', ageMinutes: 2600 },
      ],
      subtasks: [
        { title: 'Image and enroll device', completed: true, assignee: 'sarah@acmecorp.com' },
        { title: 'Push VPN + email profiles', completed: true, assignee: 'sarah@acmecorp.com' },
      ],
      audit: [
        { action: 'Status changed Resolved → Closed', actor: 'sarah@acmecorp.com', ageMinutes: 2500 },
        { action: 'Created ticket via Service Portal', actor: 'aisha.khan@acmecorp.com', ageMinutes: 2880 },
      ],
    },
  ];

  const existingCount = await prisma.ticket.count();
  if (demo && existingCount === 0) {
    for (const t of ticketSeeds) {
      const requester = users[t.requester];
      const assignee = t.assignee ? users[t.assignee] : null;
      const ticket = await prisma.ticket.create({
        data: {
          ticketNumber: t.number,
          subject: t.subject,
          description: t.description,
          status: t.status,
          priority: t.priority,
          category: t.category,
          environment: t.environment,
          assignedTeam: t.team,
          asset: t.asset,
          slaTargetMinutes: t.slaTarget,
          slaRemainingMinutes: t.slaRemaining,
          resolutionNotes: t.resolutionNotes,
          tags: t.tags,
          requesterId: requester.id,
          assigneeId: assignee?.id,
          createdAt: mins(t.ageMinutes),
          // Terminal seed tickets need a resolution timestamp for analytics
          // (V3-7). Use the ticket's own age so durations stay realistic.
          resolvedAt:
            t.status === 'RESOLVED' || t.status === 'CLOSED'
              ? mins(Math.max(t.ageMinutes - 60, 0))
              : null,
        },
      });
      for (const c of t.comments) {
        await prisma.comment.create({
          data: {
            ticketId: ticket.id,
            body: c.body,
            visibility: c.visibility,
            authorId: users[c.author].id,
            createdAt: mins(c.ageMinutes),
          },
        });
      }
      for (const s of t.subtasks) {
        await prisma.subtask.create({
          data: {
            ticketId: ticket.id,
            title: s.title,
            completed: s.completed,
            assigneeId: s.assignee ? users[s.assignee].id : null,
          },
        });
      }
      for (const a of t.audit) {
        await prisma.auditLog.create({
          data: {
            ticketId: ticket.id,
            action: a.action,
            actorId: users[a.actor].id,
            createdAt: mins(a.ageMinutes),
          },
        });
      }
    }
    // eslint-disable-next-line no-console
    console.log(`Seeded ${ticketSeeds.length} tickets.`);
  } else if (demo) {
    // eslint-disable-next-line no-console
    console.log('Tickets already present; skipping ticket seed.');
  }

  // ---- Email notification templates (v2 #9) ----
  for (const t of DEFAULT_TEMPLATES) {
    await prisma.emailTemplate.upsert({
      where: { eventKey: t.eventKey },
      update: {},
      create: t,
    });
  }

  // ---- Reference values (V3-4): mirror the built-in enum members ----
  const referenceDefaults: { kind: 'TICKET_STATUS' | 'TICKET_PRIORITY' | 'CATEGORY' | 'ENVIRONMENT'; key: string; sortOrder: number }[] = [
    ...['OPEN', 'IN_PROGRESS', 'PENDING_CUSTOMER', 'ESCALATED', 'RESOLVED', 'CLOSED'].map((key, i) => ({ kind: 'TICKET_STATUS' as const, key, sortOrder: i })),
    ...['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((key, i) => ({ kind: 'TICKET_PRIORITY' as const, key, sortOrder: i })),
    ...['INFRASTRUCTURE_CLOUD', 'IDENTITY_IAM', 'NETWORK_VPN', 'ENDPOINT_HARDWARE', 'ENTERPRISE_SAAS', 'SECURITY_INCIDENT'].map((key, i) => ({ kind: 'CATEGORY' as const, key, sortOrder: i })),
    ...['PRODUCTION', 'STAGING', 'CORPORATE_HQ', 'REMOTE'].map((key, i) => ({ kind: 'ENVIRONMENT' as const, key, sortOrder: i })),
  ];
  for (const rv of referenceDefaults) {
    await prisma.referenceValue.upsert({
      where: { kind_key: { kind: rv.kind, key: rv.key } },
      update: {},
      create: rv,
    });
  }

  // eslint-disable-next-line no-console
  console.log(
    demo
      ? `Seed complete. Default password for all seeded demo users: ${DEMO_PASSWORD}`
      : 'Clean-profile seed complete (permissions, role baselines, reference values, email templates, bootstrap admin). Demo roster skipped — set SEED_DEMO_DATA=true for demo data.',
  );
}

// CLI entry: `node dist/prisma/seed.js` (production image, no ts-node
// needed) or `ts-node prisma/seed.ts` (dev). Importing this module — e.g.
// from a test — must not connect to a database.
if (require.main === module) {
  const prisma = new PrismaClient();
  seedDatabase(prisma, optionsFromEnv())
    .catch((e) => {
      // eslint-disable-next-line no-console
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
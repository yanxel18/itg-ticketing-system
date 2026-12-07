import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import {
  Database,
  Info,
  KeyRound,
  Mail,
  Route,
  ShieldCheck,
  Users,
  Workflow,
} from 'lucide-react';
import { useTicketStore } from '../../store/useTicketStore';
import {
  CATEGORIES,
  ENVIRONMENTS,
  PRIORITIES,
  STATUSES,
  STATUS_LABELS,
  PRIORITY_LABELS,
  USER_BASES,
} from '../../types/ticketing';
import { APP_TITLE, APP_SUBTITLE, API_URL } from '../../config/env';
import EmailNotificationsView from './EmailNotificationsView';

type SubPage =
  | 'general'
  | 'users'
  | 'permissions'
  | 'reference'
  | 'routing'
  | 'macros'
  | 'email';

const SUB_PAGES: { key: SubPage; label: string; icon: typeof Info }[] = [
  { key: 'general', label: 'General', icon: Info },
  { key: 'users', label: 'Users & Roles', icon: Users },
  { key: 'permissions', label: 'Permissions', icon: ShieldCheck },
  { key: 'reference', label: 'Reference Data', icon: Database },
  { key: 'routing', label: 'Routing Rules', icon: Route },
  { key: 'macros', label: 'Macros', icon: Workflow },
  { key: 'email', label: 'Email', icon: Mail },
];

export default function SettingsView() {
  const [sub, setSub] = useState<SubPage>('general');
  const currentUser = useTicketStore((s) => s.currentUser);
  const isAdmin = currentUser.role === 'admin';

  return (
    <div className="flex gap-4 px-4 pb-6">
      {/* Sub-page nav */}
      <nav className="w-48 shrink-0 space-y-0.5" aria-label="Settings sections">
        {SUB_PAGES.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setSub(key)}
            className={clsx(
              'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors',
              sub === key
                ? 'bg-indigo-50 font-medium text-indigo-700'
                : 'text-slate-600 hover:bg-slate-100',
            )}
          >
            <Icon size={14} className="shrink-0" /> {label}
          </button>
        ))}
      </nav>

      <div className="min-w-0 flex-1">
        {!isAdmin && sub !== 'general' && (
          <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
            Most settings require administrator rights — some sections may show limited data.
          </div>
        )}
        {sub === 'general' && <GeneralSubPage />}
        {sub === 'users' && <UsersRolesSubPage />}
        {sub === 'permissions' && <PermissionsSubPage />}
        {sub === 'reference' && <ReferenceDataSubPage />}
        {sub === 'routing' && <RoutingSubPage />}
        {sub === 'macros' && <MacrosSubPage />}
        {sub === 'email' && <EmailNotificationsView />}
      </div>
    </div>
  );
}

function Card({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {description && <p className="text-[11px] text-slate-400">{description}</p>}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function GeneralSubPage() {
  const currentUser = useTicketStore((s) => s.currentUser);
  return (
    <div className="space-y-4">
      <Card title="System" description="Environment-driven configuration (edit via .env / VITE_* variables).">
        <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
          <div><dt className="font-medium text-slate-500">Title</dt><dd className="text-slate-800">{APP_TITLE}</dd></div>
          <div><dt className="font-medium text-slate-500">Subtitle</dt><dd className="text-slate-800">{APP_SUBTITLE}</dd></div>
          <div><dt className="font-medium text-slate-500">API endpoint</dt><dd className="font-mono text-slate-800">{API_URL}</dd></div>
          <div><dt className="font-medium text-slate-500">Signed in as</dt><dd className="text-slate-800">{currentUser.name} ({currentUser.role})</dd></div>
        </dl>
      </Card>
      <Card title="Where to manage what">
        <ul className="list-disc space-y-1 pl-4 text-xs text-slate-600">
          <li>Accounts: <strong>User Management</strong> (sidebar) — create/edit users, reset passwords, activate/deactivate.</li>
          <li>Response macros & routing defaults: <strong>Macros &amp; Admin Config</strong> (sidebar).</li>
          <li>SMTP server, email templates, outbox: <strong>Email</strong> section (this page) or the Email Notifications view.</li>
          <li>Per-user permission grants: <strong>Permissions</strong> section (this page).</li>
        </ul>
      </Card>
    </div>
  );
}

function UsersRolesSubPage() {
  const users = useTicketStore((s) => s.users);
  const agents = useTicketStore((s) => s.agents);
  const byRole = (role: string) => users.filter((u) => u.role === role);
  return (
    <div className="space-y-4">
      <Card title="Accounts by role" description="Managed in User Management (sidebar). Read-only overview here.">
        <div className="grid gap-4 sm:grid-cols-3">
          {(['admin', 'agent', 'requester'] as const).map((role) => (
            <div key={role}>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                {role} ({byRole(role).length})
              </div>
              <ul className="space-y-1">
                {byRole(role).map((u) => (
                  <li key={u.id} className="flex items-center justify-between rounded-md border border-slate-100 px-2 py-1.5 text-xs">
                    <span className="min-w-0 truncate">
                      <span className="font-medium text-slate-800">{u.name}</span>
                      {u.username && <span className="ml-1 font-mono text-[10px] text-slate-400">{u.username}</span>}
                    </span>
                    <span className={clsx('ml-2 rounded-full px-1.5 py-0.5 text-[10px] font-medium', u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>
                      {u.active ? 'active' : 'inactive'}
                    </span>
                  </li>
                ))}
                {byRole(role).length === 0 && <li className="text-[11px] italic text-slate-400">No accounts</li>}
              </ul>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Assignees available for routing" description={`${agents.length} agent(s) can be assigned via routing rules or ticket edits.`}>
        <div className="flex flex-wrap gap-1.5">
          {agents.map((a) => (
            <span key={a.id} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600">
              {a.name}
            </span>
          ))}
          {agents.length === 0 && <span className="text-[11px] italic text-slate-400">No agents loaded</span>}
        </div>
      </Card>
    </div>
  );
}

function PermissionsSubPage() {
  const permissionKeys = useTicketStore((s) => s.permissionKeys);
  const roleGrants = useTicketStore((s) => s.roleGrants);
  const userGrantOverview = useTicketStore((s) => s.userGrantOverview);
  const refreshPermissions = useTicketStore((s) => s.refreshPermissions);
  const grantPermission = useTicketStore((s) => s.grantPermission);
  const revokePermission = useTicketStore((s) => s.revokePermission);

  const [selectedUserId, setSelectedUserId] = useState('');
  const [grantKey, setGrantKey] = useState('');

  useEffect(() => {
    void refreshPermissions().catch(() => undefined);
  }, [refreshPermissions]);

  const selectedUser = userGrantOverview.find((u) => u.id === selectedUserId);

  return (
    <div className="space-y-4">
      <Card title="Role baseline grants" description="Every permission each role has by default (code-defined baseline).">
        <div className="grid gap-4 sm:grid-cols-3">
          {roleGrants.map((entry) => (
            <div key={entry.role}>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                {entry.role} ({entry.keys.length})
              </div>
              <ul className="space-y-0.5">
                {entry.keys.map((k) => (
                  <li key={k} className="font-mono text-[11px] text-slate-600">{k}</li>
                ))}
              </ul>
            </div>
          ))}
          {roleGrants.length === 0 && <span className="text-[11px] italic text-slate-400">Load failed or no access.</span>}
        </div>
      </Card>

      <Card title="User-level grants" description="Extra permissions on top of the role baseline. Select a user, then grant or revoke.">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="input-base !w-64 !py-1 text-xs"
            aria-label="Select user"
          >
            <option value="">Select a user…</option>
            {userGrantOverview.map((u) => (
              <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
            ))}
          </select>
          <select
            value={grantKey}
            onChange={(e) => setGrantKey(e.target.value)}
            className="input-base !w-56 !py-1 font-mono text-xs"
            aria-label="Permission to grant"
          >
            <option value="">Permission…</option>
            {permissionKeys.map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>
          <button
            type="button"
            className="btn-primary !py-1 text-xs"
            disabled={!selectedUserId || !grantKey}
            onClick={() => {
              if (!selectedUserId || !grantKey) return;
              void grantPermission(selectedUserId, grantKey).catch(() => undefined);
              setGrantKey('');
            }}
          >
            <KeyRound size={12} /> Grant
          </button>
        </div>

        {selectedUser ? (
          <div className="rounded-md border border-slate-100">
            <div className="border-b border-slate-100 px-3 py-2 text-xs font-medium text-slate-700">
              {selectedUser.name} — {selectedUser.email} ({selectedUser.role})
            </div>
            <ul className="divide-y divide-slate-50">
              {selectedUser.grants.length === 0 && (
                <li className="px-3 py-2 text-[11px] italic text-slate-400">No extra grants (role baseline only).</li>
              )}
              {selectedUser.grants.map((k) => (
                <li key={k} className="flex items-center justify-between px-3 py-1.5">
                  <span className="font-mono text-[11px] text-slate-600">{k}</span>
                  <button
                    type="button"
                    className="rounded px-1.5 py-0.5 text-[11px] text-red-600 transition-colors hover:bg-red-50"
                    onClick={() => void revokePermission(selectedUser.id, k).catch(() => undefined)}
                  >
                    Revoke
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-[11px] italic text-slate-400">Select a user to view or change their extra grants.</p>
        )}
      </Card>
    </div>
  );
}

function ReferenceDataSubPage() {
  return (
    <div className="space-y-4">
      <Card title="Ticket statuses">
        <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3">
          {STATUSES.map((s) => (
            <li key={s} className="text-xs text-slate-600">• {STATUS_LABELS[s]}</li>
          ))}
        </ul>
      </Card>
      <Card title="Priorities">
        <ul className="grid grid-cols-2 gap-1 sm:grid-cols-4">
          {PRIORITIES.map((p) => (
            <li key={p} className="text-xs text-slate-600">• {PRIORITY_LABELS[p]}</li>
          ))}
        </ul>
      </Card>
      <Card title="Categories">
        <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {CATEGORIES.map((c) => (
            <li key={c} className="text-xs text-slate-600">• {c}</li>
          ))}
        </ul>
      </Card>
      <Card title="Environments & bases">
        <div className="flex flex-wrap gap-1.5">
          {ENVIRONMENTS.map((e) => (
            <span key={e} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600">{e}</span>
          ))}
          {USER_BASES.map((b) => (
            <span key={b} className="rounded-full border border-indigo-100 bg-indigo-50 px-2 py-0.5 font-mono text-[11px] text-indigo-700">{b}</span>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-slate-400">
          These reference values are defined in code (<span className="font-mono">types/ticketing.ts</span>) and shared by all views.
        </p>
      </Card>
    </div>
  );
}

function RoutingSubPage() {
  const routingRules = useTicketStore((s) => s.routingRules);
  const agents = useTicketStore((s) => s.agents);
  return (
    <Card title="Team routing & SLA defaults" description="Read-only mirror. Edit in Macros & Admin Config (sidebar).">
      <div className="divide-y divide-slate-100">
        {routingRules.map((rule) => {
          const assignee = agents.find((a) => a.id === rule.assigneeId);
          return (
            <div key={rule.id} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 py-2">
              <div className="min-w-0 truncate text-xs font-medium text-slate-800">{rule.category}</div>
              <div className="text-xs text-slate-600">{rule.team}</div>
              <div className="text-[11px] text-slate-400">
                {assignee ? assignee.name : 'Unassigned'} · SLA {rule.slaTargetMinutes}m
              </div>
            </div>
          );
        })}
        {routingRules.length === 0 && <span className="text-[11px] italic text-slate-400">No routing rules loaded.</span>}
      </div>
    </Card>
  );
}

function MacrosSubPage() {
  const macros = useTicketStore((s) => s.macros);
  return (
    <Card title="Response macros" description="Read-only mirror. Create/edit in Macros & Admin Config (sidebar).">
      <div className="divide-y divide-slate-100">
        {macros.map((m) => (
          <div key={m.id} className="flex items-center gap-2 py-2">
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-slate-800">{m.title}</div>
              <div className="font-mono text-[11px] text-indigo-600">{m.shortcut}</div>
            </div>
          </div>
        ))}
        {macros.length === 0 && <span className="text-[11px] italic text-slate-400">No macros loaded.</span>}
      </div>
    </Card>
  );
}
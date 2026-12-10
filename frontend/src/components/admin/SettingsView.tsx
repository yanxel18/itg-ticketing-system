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
import { hasPermission } from '../../store/permissions';
import { useTranslation } from 'react-i18next';
import type { GqlReferenceValue, ReferenceKind } from '../../api/mappers';
import type { SettingsSubPage } from '../../types/ticketing';
import { APP_TITLE, APP_SUBTITLE, API_URL } from '../../config/env';
import EmailNotificationsView from './EmailNotificationsView';

const SUB_PAGES: { key: SettingsSubPage; labelKey: string; icon: typeof Info }[] = [
  { key: 'general', labelKey: 'settings.general', icon: Info },
  { key: 'users', labelKey: 'settings.usersRoles', icon: Users },
  { key: 'permissions', labelKey: 'settings.permissions', icon: ShieldCheck },
  { key: 'reference', labelKey: 'settings.reference', icon: Database },
  { key: 'routing', labelKey: 'settings.routing', icon: Route },
  { key: 'macros', labelKey: 'settings.macros', icon: Workflow },
  { key: 'email', labelKey: 'settings.email', icon: Mail },
];

export default function SettingsView() {
  // The active sub-page lives in the store (V5-17) so global search results
  // can deep-link into it (macros / routing / reference data).
  const sub = useTicketStore((s) => s.settingsSubPage);
  const setSub = useTicketStore((s) => s.setSettingsSubPage);
  const currentUser = useTicketStore((s) => s.currentUser);
  const isAdmin = currentUser.role === 'admin';
  const { t } = useTranslation();

  return (
    <div className="flex gap-4 px-4 pb-6">
      {/* Sub-page nav */}
      <nav className="w-48 shrink-0 space-y-0.5" aria-label={t('settings.sectionsAria')}>
        {SUB_PAGES.map(({ key, labelKey, icon: Icon }) => (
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
            <Icon size={14} className="shrink-0" /> {t(labelKey)}
          </button>
        ))}
      </nav>

      <div className="min-w-0 flex-1">
        {!isAdmin && sub !== 'general' && (
          <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
            {t('settings.limitedDataHint')}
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
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <Card title={t('settings.system')} description={t('settings.systemDesc')}>
        <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
          <div><dt className="font-medium text-slate-500">Title</dt><dd className="text-slate-800">{APP_TITLE}</dd></div>
          <div><dt className="font-medium text-slate-500">{t('settings.subtitle')}</dt><dd className="text-slate-800">{APP_SUBTITLE}</dd></div>
          <div><dt className="font-medium text-slate-500">{t('settings.apiEndpoint')}</dt><dd className="font-mono text-slate-800">{API_URL}</dd></div>
          <div><dt className="font-medium text-slate-500">{t('settings.signedInAs')}</dt><dd className="text-slate-800">{currentUser.name} ({currentUser.role})</dd></div>
        </dl>
      </Card>
      <Card title={t('settings.whereToManage')}>
        <ul className="list-disc space-y-1 pl-4 text-xs text-slate-600">
          <li>{t('settings.manageAccounts')} <strong>User Management</strong> — {t('settings.manageAccountsDetail')}</li>
          <li>{t('settings.manageMacros')} <strong>Macros &amp; Admin Config</strong> {t('settings.manageMacrosDetail')}</li>
          <li>{t('settings.manageEmail')} <strong>Email</strong> {t('settings.manageEmailDetail')}</li>
          <li>{t('settings.managePermissions')} <strong>Permissions</strong> {t('settings.managePermissionsDetail')}</li>
        </ul>
      </Card>
      <SlaHorizonCard />
      <SearchIndexCard />
    </div>
  );
}

/**
 * Admin-only SLA at-risk horizon control (V5-18). The value is org-wide
 * policy stored server-side, so every session's highlighting and counts move
 * together; the KPI bar only displays it.
 */
function SlaHorizonCard() {
  const { t } = useTranslation();
  const slaThreshold = useTicketStore((s) => s.slaAtRiskThresholdMinutes);
  const permissions = useTicketStore((s) => s.currentUser.permissions);
  const saveSlaHorizon = useTicketStore((s) => s.saveSlaHorizon);
  const [draft, setDraft] = useState(String(slaThreshold));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setDraft(String(slaThreshold));
  }, [slaThreshold]);
  if (!hasPermission(permissions, 'system.settingsManage')) return null;
  const parsed = Number(draft);
  const dirty = draft.trim() !== '' && Number.isFinite(parsed) && parsed !== slaThreshold;
  return (
    <Card
      title={t('settings.slaHorizonTitle')}
      description={t('settings.slaHorizonDesc')}
    >
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="sla-horizon" className="text-xs font-medium text-slate-600">
            {t('settings.slaHorizonLabel')}
          </label>
          <div className="flex items-center gap-2">
            <input
              id="sla-horizon"
              type="number"
              min={0}
              max={10080}
              step={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="input-base w-28 font-mono tabular-nums"
            />
            <span className="text-xs text-slate-500">{t('common.minutes')}</span>
          </div>
        </div>
        <button
          type="button"
          disabled={busy || !dirty}
          onClick={() => {
            setBusy(true);
            void saveSlaHorizon(Number(draft))
              .catch(() => undefined)
              .finally(() => setBusy(false));
          }}
          className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-40"
        >
          {busy ? t('common.loading') : t('settings.slaHorizonSave')}
        </button>
      </div>
      <p className="mt-2 text-[11px] leading-snug text-slate-400">
        {t('settings.slaHorizonHint')}
      </p>
    </Card>
  );
}

/** Admin-only Elasticsearch reindex control (V3-5). */
function SearchIndexCard() {
  const { t } = useTranslation();
  const isAdmin = useTicketStore((s) => s.currentUser.role === 'admin');
  const reindexSearch = useTicketStore((s) => s.reindexSearch);
  const [busy, setBusy] = useState(false);
  if (!isAdmin) return null;
  return (
    <Card title={t('settings.searchIndexTitle')} description={t('settings.searchIndexDesc')}>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void reindexSearch()
            .catch(() => undefined)
            .finally(() => setBusy(false));
        }}
        className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-40"
      >
        {busy ? t('common.loading') : t('settings.searchReindex')}
      </button>
    </Card>
  );
}

function UsersRolesSubPage() {
  const users = useTicketStore((s) => s.users);
  const agents = useTicketStore((s) => s.agents);
  const { t } = useTranslation();
  const byRole = (role: string) => users.filter((u) => u.role === role);
  return (
    <div className="space-y-4">
      <Card title={t('settings.accountsByRole')} description={t('settings.accountsByRoleDesc')}>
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
                      {u.active ? t('users.active') : t('users.inactive')}
                    </span>
                  </li>
                ))}
                {byRole(role).length === 0 && <li className="text-[11px] italic text-slate-400">{t('settings.noAccounts')}</li>}
              </ul>
            </div>
          ))}
        </div>
      </Card>
      <Card title={t('settings.assignees')} description={t('settings.assigneesDesc', { count: agents.length })}>
        <div className="flex flex-wrap gap-1.5">
          {agents.map((a) => (
            <span key={a.id} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600">
              {a.name}
            </span>
          ))}
          {agents.length === 0 && <span className="text-[11px] italic text-slate-400">{t('settings.noAgentsLoaded')}</span>}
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
  const { t } = useTranslation();

  useEffect(() => {
    void refreshPermissions().catch(() => undefined);
  }, [refreshPermissions]);

  const selectedUser = userGrantOverview.find((u) => u.id === selectedUserId);

  return (
    <div className="space-y-4">
      <Card title={t('settings.roleBaseline')} description={t('settings.roleBaselineDesc')}>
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
          {roleGrants.length === 0 && <span className="text-[11px] italic text-slate-400">{t('settings.loadFailed')}</span>}
        </div>
      </Card>

      <Card title={t('settings.userGrants')} description={t('settings.userGrantsDesc')}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="input-base !w-64 !py-1 text-xs"
            aria-label={t('settings.selectUser')}
          >
            <option value="">{t('settings.selectUserPlaceholder')}</option>
            {userGrantOverview.map((u) => (
              <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
            ))}
          </select>
          <select
            value={grantKey}
            onChange={(e) => setGrantKey(e.target.value)}
            className="input-base !w-56 !py-1 font-mono text-xs"
            aria-label={t('settings.permissions')}
          >
            <option value="">{t('settings.permissionPlaceholder')}</option>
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
            <KeyRound size={12} /> {t('settings.grant')}
          </button>
        </div>

        {selectedUser ? (
          <div className="rounded-md border border-slate-100">
            <div className="border-b border-slate-100 px-3 py-2 text-xs font-medium text-slate-700">
              {selectedUser.name} — {selectedUser.email} ({selectedUser.role})
            </div>
            <ul className="divide-y divide-slate-50">
              {selectedUser.grants.length === 0 && (
                <li className="px-3 py-2 text-[11px] italic text-slate-400">{t('settings.noExtraGrants')}</li>
              )}
              {selectedUser.grants.map((k) => (
                <li key={k} className="flex items-center justify-between px-3 py-1.5">
                  <span className="font-mono text-[11px] text-slate-600">{k}</span>
                  <button
                    type="button"
                    className="rounded px-1.5 py-0.5 text-[11px] text-red-600 transition-colors hover:bg-red-50"
                    onClick={() => void revokePermission(selectedUser.id, k).catch(() => undefined)}
                  >
                    {t('settings.revoke')}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-[11px] italic text-slate-400">{t('settings.selectUserHint')}</p>
        )}
      </Card>
    </div>
  );
}

/**
 * Built-in fallback rows used when the API does not return reference values
 * (e.g. the session lacks `reference.read`). Mirrors the backend seed keys.
 */
const FALLBACK_REFERENCE: Record<ReferenceKind, string[]> = {
  TICKET_STATUS: ['OPEN', 'IN_PROGRESS', 'PENDING_CUSTOMER', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  TICKET_PRIORITY: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'],
  CATEGORY: ['INFRASTRUCTURE_CLOUD', 'IDENTITY_IAM', 'NETWORK_VPN', 'ENDPOINT_HARDWARE', 'ENTERPRISE_SAAS', 'SECURITY_INCIDENT'],
  ENVIRONMENT: ['PRODUCTION', 'STAGING', 'CORPORATE_HQ', 'REMOTE'],
};

function ReferenceDataSubPage() {
  const { t } = useTranslation();
  const referenceValues = useTicketStore((s) => s.referenceValues);
  const refreshReferenceValues = useTicketStore((s) => s.refreshReferenceValues);
  const createReferenceValue = useTicketStore((s) => s.createReferenceValue);
  const updateReferenceValue = useTicketStore((s) => s.updateReferenceValue);
  const archiveReferenceValue = useTicketStore((s) => s.archiveReferenceValue);
  const restoreReferenceValue = useTicketStore((s) => s.restoreReferenceValue);
  const isAdmin = useTicketStore((s) => s.currentUser.role === 'admin');

  const [newKind, setNewKind] = useState<ReferenceKind>('CATEGORY');
  const [newKey, setNewKey] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editSortOrder, setEditSortOrder] = useState('');

  useEffect(() => {
    if (referenceValues.length === 0) void refreshReferenceValues();
  }, [referenceValues.length, refreshReferenceValues]);

  const kinds: ReferenceKind[] = ['TICKET_STATUS', 'TICKET_PRIORITY', 'CATEGORY', 'ENVIRONMENT'];

  const rowsFor = (kind: ReferenceKind): GqlReferenceValue[] => {
    const apiRows = referenceValues.filter((v) => v.kind === kind);
    if (apiRows.length > 0) return apiRows;
    // API returned nothing (read denied / offline): show built-in defaults
    // so the page is never empty.
    return FALLBACK_REFERENCE[kind].map((key, i) => ({
      id: `fallback-${kind}-${key}`,
      kind,
      key,
      label: key,
      sortOrder: i,
      active: true,
    }));
  };

  const handleCreate = () => {
    const key = newKey.trim();
    if (!key) return;
    void (async () => {
      try {
        await createReferenceValue({ kind: newKind, key, label: newLabel.trim() || undefined });
        setNewKey('');
        setNewLabel('');
      } catch {
        // toast already pushed by store
      }
    })();
  };

  const startEdit = (v: GqlReferenceValue) => {
    setEditingId(v.id);
    setEditLabel(v.label);
    setEditSortOrder(String(v.sortOrder));
  };

  const saveEdit = (id: string) => {
    const sortOrder = parseInt(editSortOrder, 10);
    void (async () => {
      try {
        await updateReferenceValue(id, {
          label: editLabel.trim(),
          sortOrder: Number.isFinite(sortOrder) ? sortOrder : undefined,
        });
        setEditingId(null);
      } catch {
        // toast already pushed by store
      }
    })();
  };

  return (
    <div className="space-y-4">
      {isAdmin && (
        <Card title={t('settings.refAddTitle')} description={t('settings.refAddDesc')}>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[11px] text-slate-500">
              {t('settings.refKind')}
              <select
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as ReferenceKind)}
                className="rounded-md border border-slate-200 px-2 py-1.5 text-xs text-slate-700"
              >
                {kinds.map((k) => (
                  <option key={k} value={k}>{t(`settings.refKind_${k}`)}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-slate-500">
              {t('settings.refKey')}
              <input
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="NEW_STATUS"
                className="w-40 rounded-md border border-slate-200 px-2 py-1.5 font-mono text-xs text-slate-700"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-slate-500">
              {t('settings.refLabel')}
              <input
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder={t('settings.refLabel')}
                className="w-48 rounded-md border border-slate-200 px-2 py-1.5 text-xs text-slate-700"
              />
            </label>
            <button
              type="button"
              onClick={handleCreate}
              disabled={!newKey.trim()}
              className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-40"
            >
              {t('common.create')}
            </button>
          </div>
        </Card>
      )}

      {kinds.map((kind) => {
        const all = rowsFor(kind);
        const visible = showArchived ? all : all.filter((v) => v.active);
        return (
          <Card key={kind} title={t(`settings.refKind_${kind}`)}>
            <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((v) => (
                <li
                  key={v.id}
                  className={clsx(
                    'flex items-center gap-2 rounded-md border px-2 py-1.5',
                    v.active ? 'border-slate-100' : 'border-slate-100 bg-slate-50 opacity-60',
                  )}
                >
                  {editingId === v.id ? (
                    <>
                      <input
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        className="min-w-0 flex-1 rounded border border-slate-200 px-1.5 py-0.5 text-xs text-slate-700"
                        aria-label={t('settings.refLabel')}
                      />
                      <input
                        value={editSortOrder}
                        onChange={(e) => setEditSortOrder(e.target.value)}
                        type="number"
                        className="w-16 rounded border border-slate-200 px-1.5 py-0.5 text-xs text-slate-700"
                        aria-label={t('settings.refSortOrder')}
                      />
                      <button type="button" className="text-[11px] text-indigo-600 hover:underline" onClick={() => saveEdit(v.id)}>
                        {t('common.save')}
                      </button>
                      <button type="button" className="text-[11px] text-slate-400 hover:underline" onClick={() => setEditingId(null)}>
                        {t('common.cancel')}
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate text-xs text-slate-700" title={v.key}>
                        {v.label || v.key}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">#{v.sortOrder}</span>
                      {!v.active && (
                        <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-500">
                          {t('settings.refArchivedBadge')}
                        </span>
                      )}
                      {/* Fallback rows are synthetic (no database id) — an update
                          against them fails with REF_VALUE_NOT_FOUND, so keep them
                          read-only. Real rows always use UUID ids. */}
                      {isAdmin && !v.id.startsWith('fallback-') && (
                        <span className="flex items-center gap-1.5">
                          <button type="button" className="text-[11px] text-indigo-600 hover:underline" onClick={() => startEdit(v)}>
                            {t('common.edit')}
                          </button>
                          {v.active ? (
                            <button
                              type="button"
                              className="text-[11px] text-red-600 hover:underline"
                              onClick={() => void archiveReferenceValue(v.id).catch(() => undefined)}
                            >
                              {t('settings.refArchive')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="text-[11px] text-emerald-600 hover:underline"
                              onClick={() => void restoreReferenceValue(v.id).catch(() => undefined)}
                            >
                              {t('settings.refRestore')}
                            </button>
                          )}
                        </span>
                      )}
                    </>
                  )}
                </li>
              ))}
              {visible.length === 0 && (
                <li className="text-[11px] italic text-slate-400">{t('settings.refEmpty')}</li>
              )}
            </ul>
          </Card>
        );
      })}

      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-[11px] text-slate-500">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          {t('settings.refShowArchived')}
        </label>
        <p className="text-[11px] text-slate-400">
          {t('settings.referenceNote')} <span className="font-mono">reference_values</span> {t('settings.referenceNoteSuffix')}
        </p>
      </div>
    </div>
  );
}

function RoutingSubPage() {
  const routingRules = useTicketStore((s) => s.routingRules);
  const agents = useTicketStore((s) => s.agents);
  const { t } = useTranslation();
  return (
    <Card title={t('settings.routingDefaults')} description={t('settings.routingDefaultsDesc')}>
      <div className="divide-y divide-slate-100">
        {routingRules.map((rule) => {
          const assignee = agents.find((a) => a.id === rule.assigneeId);
          return (
            <div key={rule.id} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 py-2">
              <div className="min-w-0 truncate text-xs font-medium text-slate-800">{rule.category}</div>
              <div className="text-xs text-slate-600">{rule.team}</div>
              <div className="text-[11px] text-slate-400">
                {assignee ? assignee.name : t('common.unassigned')} · SLA {rule.slaTargetMinutes}m
              </div>
            </div>
          );
        })}
        {routingRules.length === 0 && <span className="text-[11px] italic text-slate-400">{t('settings.noRoutingRules')}</span>}
      </div>
    </Card>
  );
}

function MacrosSubPage() {
  const macros = useTicketStore((s) => s.macros);
  const { t } = useTranslation();
  return (
    <Card title={t('settings.responseMacros')} description={t('settings.responseMacrosDesc')}>
      <div className="divide-y divide-slate-100">
        {macros.map((m) => (
          <div key={m.id} className="flex items-center gap-2 py-2">
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-slate-800">{m.title}</div>
              <div className="font-mono text-[11px] text-indigo-600">{m.shortcut}</div>
            </div>
          </div>
        ))}
        {macros.length === 0 && <span className="text-[11px] italic text-slate-400">{t('settings.noMacrosLoaded')}</span>}
      </div>
    </Card>
  );
}
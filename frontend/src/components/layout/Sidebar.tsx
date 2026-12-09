import { useState } from 'react';
import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  BarChart3,
  Columns3,
  History,
  Inbox,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings2,
  Sun,
  Moon,
  Monitor,
  Tag,
  UserCheck,
  UserRound,
  Users,
  X,
  Mail,
} from 'lucide-react';
import { useTicketStore } from '../../store/useTicketStore';
import { useThemeStore, type ThemePreference } from '../../store/useThemeStore';
import { setLanguage, type AppLanguage } from '../../i18n';
import type { ViewKey } from '../../types/ticketing';
import { APP_TITLE } from '../../config/env';
import LogoMark from '../common/Logo';

// `perms` lists the permissions (any-of) that unlock a nav item; the check
// runs against the server-computed effective permissions on `currentUser`
// (PR #38), so per-user grants are honoured and the mapping never drifts
// from the server's role baselines. Keys mirror
// backend/src/permissions/permission-keys.ts; the server stays the source
// of truth for enforcement — this only decides what the UI offers.
// A missing `perms` means "no permission required". A session without a
// permission list at all (the offline seed user) sees everything: there is
// no server truth to gate on in demo mode.
const NAV_ITEMS: {
  key: ViewKey;
  labelKey: string;
  icon: typeof Inbox;
  perms?: string[];
}[] = [
  // i18n keys into `shell.*` (TODO_V3 #V3-1); `labelKey` resolves per language.
  { key: 'all', labelKey: 'shell.allTickets', icon: LayoutDashboard, perms: ['ticket.read'] },
  { key: 'my_queue', labelKey: 'shell.myQueue', icon: UserCheck, perms: ['ticket.read'] },
  { key: 'sla_risk', labelKey: 'shell.slaRisk', icon: AlertTriangle, perms: ['ticket.read'] },
  { key: 'kanban', labelKey: 'shell.kanban', icon: Columns3, perms: ['ticket.read'] },
  { key: 'analytics', labelKey: 'shell.analytics', icon: BarChart3, perms: ['analytics.read'] },
  { key: 'users', labelKey: 'shell.users', icon: Users, perms: ['user.manage'] },
  { key: 'profile', labelKey: 'shell.profile', icon: UserRound },
  { key: 'admin', labelKey: 'shell.admin', icon: Settings2, perms: ['macro.manage', 'routing.manage'] },
  { key: 'email', labelKey: 'shell.email', icon: Mail, perms: ['email.settingsManage', 'email.outboxRead'] },
  {
    key: 'settings',
    labelKey: 'shell.settings',
    icon: Settings2,
    perms: [
      'user.manage',
      'permission.manage',
      'reference.manage',
      'macro.manage',
      'routing.manage',
      'email.settingsManage',
    ],
  },
  { key: 'changelog', labelKey: 'shell.changelog', icon: History },
];

export default function Sidebar() {
  const activeView = useTicketStore((s) => s.activeView);
  const setActiveView = useTicketStore((s) => s.setActiveView);
  const collapsed = useTicketStore((s) => s.sidebarCollapsed);
  const setCollapsed = useTicketStore((s) => s.setSidebarCollapsed);
  const mobileOpen = useTicketStore((s) => s.mobileSidebarOpen);
  const setMobileOpen = useTicketStore((s) => s.setMobileSidebarOpen);
  const tickets = useTicketStore((s) => s.tickets);
  const currentUser = useTicketStore((s) => s.currentUser);
  const slaThreshold = useTicketStore((s) => s.slaAtRiskThresholdMinutes);
  const pinnedTags = useTicketStore((s) => s.pinnedTags);
  const tagFilters = useTicketStore((s) => s.filters.tagFilters);
  const toggleTagFilter = useTicketStore((s) => s.toggleTagFilter);
  const addPinnedTag = useTicketStore((s) => s.addPinnedTag);
  const removePinnedTag = useTicketStore((s) => s.removePinnedTag);
  const pushToast = useTicketStore((s) => s.pushToast);

  const [navFilter, setNavFilter] = useState('');
  const [newTag, setNewTag] = useState('');
  const { t } = useTranslation();

  const counts: Record<ViewKey, number> = {
    all: tickets.length,
    my_queue: tickets.filter((t) => t.assigneeId === currentUser.id && t.status !== 'resolved' && t.status !== 'closed').length,
    sla_risk: tickets.filter((t) => t.slaRemainingMinutes <= slaThreshold && t.status !== 'resolved' && t.status !== 'closed').length,
    kanban: tickets.filter((t) => t.status !== 'closed').length,
    analytics: 0,
    users: 0,
    profile: 0,
    admin: 0,
    email: 0,
    settings: 0,
    changelog: 0,
  };

  // `granted` is undefined for the offline seed user (no server truth),
  // which means "gate nothing" — see the NAV_ITEMS comment above.
  const granted = currentUser.permissions;
  const visibleNav = NAV_ITEMS.filter((item) => {
    if (granted && item.perms && !item.perms.some((p) => granted.includes(p))) {
      return false;
    }
    return t(item.labelKey).toLowerCase().includes(navFilter.toLowerCase());
  });

  return (
    <>
      {/* Mobile backdrop — only while the off-canvas drawer is open */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        className={clsx(
          'flex h-screen flex-col border-r border-slate-200 bg-white transition-transform duration-200',
          // Mobile: off-canvas drawer (slides in when mobileOpen); desktop: static column
          'fixed inset-y-0 left-0 z-40 transition-transform md:static md:z-auto md:transition-none',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
          'md:translate-x-0',
          collapsed ? 'w-14 md:w-14' : 'w-64 md:w-64',
        )}
      >
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-3">
        {!collapsed ? (
          <div className="flex min-w-0 items-center gap-2">
            <LogoMark size={28} />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-900">{APP_TITLE}</div>
              <div className="truncate text-[11px] text-slate-500">{t('shell.workspace')}</div>
            </div>
          </div>
        ) : (
          <LogoMark size={28} className="mx-auto" />
        )}
        {/* Mobile: close the drawer. Desktop: collapse / expand. */}
        <button
          type="button"
          onClick={() => (mobileOpen ? setMobileOpen(false) : setCollapsed(!collapsed))}
          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100"
          aria-label={collapsed ? t('shell.expandSidebar') : t('shell.collapseSidebar')}
        >
          {mobileOpen ? <X size={16} className="md:hidden" /> : collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </div>

      {!collapsed && (
        <div className="px-3 pt-3">
          <input
            type="text"
            value={navFilter}
            onChange={(e) => setNavFilter(e.target.value)}
            placeholder={t('shell.filterViews')}
            className="input-base !py-1.5 text-xs"
          />
        </div>
      )}

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
        {visibleNav.map(({ key, labelKey, icon: Icon }) => {
          const label = t(labelKey);
          return (
          <button
            key={key}
            type="button"
            title={label}
            onClick={() => {
              setActiveView(key);
              if (key === 'admin') pushToast(t('shell.admin'), 'info');
            }}
            className={clsx(
              'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors',
              activeView === key
                ? 'bg-indigo-50 font-medium text-indigo-700'
                : 'text-slate-600 hover:bg-slate-100',
            )}
          >
            <Icon size={16} className="shrink-0" />
            {!collapsed && (
              <>
                <span className="flex-1 truncate">{label}</span>
                {counts[key] > 0 && (
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-slate-600">
                    {counts[key]}
                  </span>
                )}
              </>
            )}
          </button>
          );
        })}
      </nav>

      {!collapsed && (
        <div className="border-t border-slate-200 px-3 py-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            <Tag size={12} /> {t('shell.pinnedTags')}
          </div>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {pinnedTags.map((tag) => (
              <span
                key={tag}
                className={clsx(
                  'group inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition-colors',
                  tagFilters.includes(tag)
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300',
                )}
              >
                <button type="button" onClick={() => toggleTagFilter(tag)} className="font-mono">
                  #{tag}
                </button>
                <button
                  type="button"
                  onClick={() => removePinnedTag(tag)}
                  className="opacity-0 transition-opacity group-hover:opacity-60 hover:!opacity-100"
                  aria-label={`${t('common.remove')} ${tag}`}
                >
                  <X size={10} />
                </button>
              </span>
            ))}
            {pinnedTags.length === 0 && <span className="text-[11px] italic text-slate-400">{t('shell.noPinnedTags')}</span>}
          </div>
          <div className="flex items-center gap-1.5">
            <Plus size={12} className="shrink-0 text-slate-400" />
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newTag.trim()) {
                  addPinnedTag(newTag);
                  setNewTag('');
                }
              }}
              placeholder={t('shell.addTagPlaceholder')}
              className="input-base !py-1 text-xs"
            />
          </div>
        </div>
      )}

      {!collapsed && <ThemeToggle />}

      {!collapsed && <LanguageToggle />}

      {!collapsed && (
        <div className="border-t border-slate-200 px-3 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
              {currentUser.avatarInitials}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-slate-800">{currentUser.name}</div>
              <div className="truncate text-[11px] text-slate-500">{currentUser.department}</div>
            </div>
          </div>
        </div>
      )}
    </aside>
    </>
  );
}

const THEME_OPTIONS: { value: ThemePreference; labelKey: string; icon: typeof Sun }[] = [
  { value: 'light', labelKey: 'common.lightTheme', icon: Sun },
  { value: 'dark', labelKey: 'common.darkTheme', icon: Moon },
  { value: 'system', labelKey: 'common.systemTheme', icon: Monitor },
];

function ThemeToggle() {
  const { t } = useTranslation();
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const idx = THEME_OPTIONS.findIndex((o) => o.value === preference);
    const next = THEME_OPTIONS[(idx + dir + THEME_OPTIONS.length) % THEME_OPTIONS.length];
    setPreference(next.value);
  };

  return (
    <div className="border-t border-slate-200 px-3 py-3">
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t('shell.theme')}</div>
      <div
        className="flex rounded-md border border-slate-200 p-0.5"
        role="radiogroup"
        aria-label={t('shell.theme')}
        onKeyDown={onKeyDown}
      >
        {THEME_OPTIONS.map(({ value, labelKey, icon: Icon }) => {
          const label = t(labelKey);
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={preference === value}
              tabIndex={preference === value ? 0 : -1}
              title={label}
              onClick={() => setPreference(value)}
              className={clsx(
                'flex flex-1 items-center justify-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors',
                preference === value ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-100',
              )}
            >
              <Icon size={12} />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const LANGUAGE_OPTIONS: { value: AppLanguage; label: string }[] = [
  { value: 'en', label: 'EN' },
  { value: 'ja', label: '日本語' },
];

function LanguageToggle() {
  const { t, i18n } = useTranslation();
  const current = i18n.language.startsWith('ja') ? 'ja' : 'en';

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const idx = LANGUAGE_OPTIONS.findIndex((o) => o.value === current);
    const next = LANGUAGE_OPTIONS[(idx + dir + LANGUAGE_OPTIONS.length) % LANGUAGE_OPTIONS.length];
    setLanguage(next.value);
  };

  return (
    <div className="border-t border-slate-200 px-3 py-3">
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t('shell.language')}</div>
      <div
        className="flex rounded-md border border-slate-200 p-0.5"
        role="radiogroup"
        aria-label={t('shell.language')}
        onKeyDown={onKeyDown}
      >
        {LANGUAGE_OPTIONS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={current === value}
            tabIndex={current === value ? 0 : -1}
            lang={value}
            onClick={() => setLanguage(value)}
            className={clsx(
              'flex flex-1 items-center justify-center rounded px-2 py-1 text-[11px] font-medium transition-colors',
              current === value ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-100',
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
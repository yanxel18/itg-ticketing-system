import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from './store/useTicketStore';
import Sidebar from './components/layout/Sidebar';
import TopHeader from './components/layout/TopHeader';
import KpiOverviewBar from './components/dashboard/KpiOverviewBar';
import TicketQueueTable from './components/tickets/TicketQueueTable';
import TicketKanbanBoard from './components/tickets/TicketKanbanBoard';
import TicketDetailDrawer from './components/tickets/TicketDetailDrawer';
import CreateTicketModal from './components/tickets/CreateTicketModal';
import SettingsAndMacrosView from './components/admin/SettingsAndMacrosView';
import UserManagementView from './components/admin/UserManagementView';
import ProfileView from './components/admin/ProfileView';
import EmailNotificationsView from './components/admin/EmailNotificationsView';
import SettingsView from './components/admin/SettingsView';
import AnalyticsView from './components/analytics/AnalyticsView';
import NotificationsView from './components/notifications/NotificationsView';
import ChangelogView from './components/changelog/ChangelogView';
import ToastContainer from './components/common/ToastContainer';
import LoginScreen from './components/common/LoginScreen';
import LogoMark from './components/common/Logo';
import TopProgress from './components/common/TopProgress';
import { SkeletonKpiRow } from './components/common/Skeleton';

const VIEW_TITLE_KEYS: Record<string, string> = {
  all: 'shell.allTickets',
  my_queue: 'shell.myQueue',
  sla_risk: 'shell.slaRisk',
  kanban: 'shell.kanban',
  analytics: 'shell.analytics',
  users: 'shell.users',
  profile: 'shell.profile',
  admin: 'shell.admin',
  email: 'shell.email',
  settings: 'shell.settings',
  notifications: 'notifications.title',
  changelog: 'shell.changelog',
};

export default function App() {
  const { t } = useTranslation();
  const activeView = useTicketStore((s) => s.activeView);
  const tickSla = useTicketStore((s) => s.tickSla);
  const bootstrap = useTicketStore((s) => s.bootstrap);
  const ticketsLoading = useTicketStore((s) => s.ticketsLoading);
  // Auth wall (v2 #12): the workspace only renders for authenticated sessions.
  const connected = useTicketStore((s) => s.apiConnected());
  // Refresh-flash fix: at startup the store holds the seed demo user, whose
  // missing permissions list would gate nothing — so the workspace stays
  // hidden until `login`/`me` establishes who this session actually is.
  const sessionReady = useTicketStore((s) => s.sessionReady);

  // Live SLA countdown: tick every 60s
  useEffect(() => {
    const timer = setInterval(() => tickSla(), 60_000);
    return () => clearInterval(timer);
  }, [tickSla]);

  // Pull data from the GraphQL API when a session token exists
  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Cmd/Ctrl+K focuses global search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const input = document.querySelector<HTMLInputElement>('header input[type="text"]');
        input?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  if (!connected) {
    return (
      <>
        <LoginScreen />
        <ToastContainer />
      </>
    );
  }

  // Connected but identity not yet confirmed (page refresh, `me` in flight):
  // render nothing but a neutral restoring screen. Showing the workspace
  // now would flash the demo user's full menu and seed tickets before the
  // real permissions arrive.
  if (!sessionReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-100">
        <LogoMark size={40} />
        <p className="text-xs text-slate-500">{t('login.restoring')}</p>
        <TopProgress />
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <TopProgress />
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader />
        <main className="flex-1 overflow-y-auto">
          <div className="flex items-center justify-between px-4 pt-4">
            <h1 className="text-base font-semibold text-slate-900">{t(VIEW_TITLE_KEYS[activeView] ?? '')}</h1>
          </div>
          {/* Skeletons stand in for the real widgets on the very first load so
              the layout is already the right shape, instead of collapsing to
              empty and reflowing when the API answers. */}
          {activeView !== 'admin' && activeView !== 'users' && activeView !== 'profile' && activeView !== 'email' && activeView !== 'settings' && activeView !== 'analytics' && activeView !== 'notifications' && activeView !== 'changelog' && (
            ticketsLoading ? <SkeletonKpiRow /> : <KpiOverviewBar />
          )}
          <div className="pt-3">
            {activeView === 'kanban' ? <TicketKanbanBoard /> : null}
            {activeView === 'admin' ? <SettingsAndMacrosView /> : null}
            {activeView === 'analytics' ? <AnalyticsView /> : null}
            {activeView === 'users' ? <UserManagementView /> : null}
            {activeView === 'profile' ? <ProfileView /> : null}
            {activeView === 'email' ? <EmailNotificationsView /> : null}
            {activeView === 'settings' ? <SettingsView /> : null}
            {activeView === 'changelog' ? <ChangelogView /> : null}
            {activeView === 'notifications' ? <NotificationsView /> : null}
            {activeView !== 'kanban' && activeView !== 'admin' && activeView !== 'users' && activeView !== 'profile' && activeView !== 'email' && activeView !== 'settings' && activeView !== 'analytics' && activeView !== 'notifications' && activeView !== 'changelog' && <TicketQueueTable />}
          </div>
        </main>
      </div>
      <TicketDetailDrawer />
      <CreateTicketModal />
      <ToastContainer />
    </div>
  );
}
import { useEffect, useState } from 'react';
import { CornerDownLeft, Menu, Plus, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';
import SignInControl from '../common/SignInControl';

export default function TopHeader() {
  const { t } = useTranslation();
  const globalSearch = useTicketStore((s) => s.filters.globalSearch);
  const setGlobalSearch = useTicketStore((s) => s.setGlobalSearch);
  const runSearch = useTicketStore((s) => s.runSearch);
  const clearSearch = useTicketStore((s) => s.clearSearch);
  const agents = useTicketStore((s) => s.agents);
  const currentUser = useTicketStore((s) => s.currentUser);
  const setCurrentUser = useTicketStore((s) => s.setCurrentUser);
  const setCreateModalOpen = useTicketStore((s) => s.setCreateModalOpen);
  const selectTicket = useTicketStore((s) => s.selectTicket);
  const tickets = useTicketStore((s) => s.tickets);
  const pushToast = useTicketStore((s) => s.pushToast);
  const setMobileSidebarOpen = useTicketStore((s) => s.setMobileSidebarOpen);

  const [jumpValue, setJumpValue] = useState('');

  // Debounced Elasticsearch search (V3-5). Empty query clears ES results so
  // the queue falls back to the plain client-side filter.
  useEffect(() => {
    const q = globalSearch.trim();
    if (!q) {
      clearSearch();
      return;
    }
    const timer = setTimeout(() => void runSearch(q), 300);
    return () => clearTimeout(timer);
  }, [globalSearch, runSearch, clearSearch]);

  const handleJump = () => {
    const digits = jumpValue.replace(/\D/g, '');
    if (!digits) return;
    const match = tickets.find((t) => t.id === `INC-${digits}`) ?? tickets.find((t) => t.id.endsWith(digits));
    if (match) {
      selectTicket(match.id);
      setJumpValue('');
      pushToast(t('header.ticketOpened', { id: match.id }), 'info');
    } else {
      pushToast(t('header.noTicketFound', { query: jumpValue }), 'error');
    }
  };

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 sm:gap-3 sm:px-4">
      {/* Mobile: open the navigation drawer */}
      <button
        type="button"
        onClick={() => setMobileSidebarOpen(true)}
        className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 md:hidden"
        aria-label={t('header.openNav')}
      >
        <Menu size={18} />
      </button>

      <div className="relative min-w-0 flex-1 sm:max-w-2xl">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={globalSearch}
          onChange={(e) => setGlobalSearch(e.target.value)}
          placeholder={t('shell.searchTickets')}
          className="input-base !pl-9 !pr-16"
        />
        <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 sm:block">
          ⌘K
        </kbd>
      </div>

      <div className="relative hidden w-44 lg:block">
        <input
          type="text"
          value={jumpValue}
          onChange={(e) => setJumpValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleJump();
          }}
          placeholder={t('header.jumpTo')}
          className="input-base !pr-8 font-mono text-xs"
        />
        <CornerDownLeft size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-300" />
      </div>

      <select
        value={currentUser.id}
        onChange={(e) => {
          const user = agents.find((a) => a.id === e.target.value);
          if (user) {
            setCurrentUser(user);
            pushToast(t('header.actingAs', { name: user.name }), 'info');
          }
        }}
        className="input-base hidden w-48 !py-1.5 text-xs sm:block"
        title={t('shell.activeRole')}
      >
        {agents.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name} · {a.role}
          </option>
        ))}
      </select>

      <SignInControl />

      <button
        type="button"
        className="btn-primary shrink-0"
        onClick={() => setCreateModalOpen(true)}
        aria-label={t('shell.newTicket')}
        title={t('shell.newTicket')}
      >
        <Plus size={16} /> <span className="hidden sm:inline">{t('shell.newTicket')}</span>
      </button>
    </header>
  );
}
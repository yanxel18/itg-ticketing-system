import { useEffect } from 'react';
import { Menu, Plus, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';

// The header is deliberately thin (TODO_V5 #V5-14): navigation lives in the
// sidebar, identity in the sidebar's account menu, and ticket lookup in the
// global search. The jump-to box and the "acting as" agent selector were
// removed with it — the former duplicated search, the latter swapped the
// session's identity in the browser only.
export default function TopHeader() {
  const { t } = useTranslation();
  const globalSearch = useTicketStore((s) => s.filters.globalSearch);
  const setGlobalSearch = useTicketStore((s) => s.setGlobalSearch);
  const runSearch = useTicketStore((s) => s.runSearch);
  const clearSearch = useTicketStore((s) => s.clearSearch);
  const setCreateModalOpen = useTicketStore((s) => s.setCreateModalOpen);
  const setMobileSidebarOpen = useTicketStore((s) => s.setMobileSidebarOpen);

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
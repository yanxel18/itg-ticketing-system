import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Menu, Plus, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';
import { groupSearchHits } from '../../store/searchResults';
import type { SearchHit } from '../../api/modules/search';
import SearchResultsPanel from './SearchResultsPanel';
import NotificationsBell from '../notifications/NotificationsBell';

// The header is deliberately thin (TODO_V5 #V5-14): navigation lives in the
// sidebar, identity in the sidebar's account menu, and ticket lookup in the
// global search. The jump-to box and the "acting as" agent selector were
// removed with it — the former duplicated search, the latter swapped the
// session's identity in the browser only.

/** Stable id for the results listbox (the input's aria-controls target). */
const RESULTS_LISTBOX_ID = 'itsm-search-results';

export default function TopHeader() {
  const { t } = useTranslation();
  const globalSearch = useTicketStore((s) => s.filters.globalSearch);
  const setGlobalSearch = useTicketStore((s) => s.setGlobalSearch);
  const runSearch = useTicketStore((s) => s.runSearch);
  const clearSearch = useTicketStore((s) => s.clearSearch);
  const setCreateModalOpen = useTicketStore((s) => s.setCreateModalOpen);
  const setMobileSidebarOpen = useTicketStore((s) => s.setMobileSidebarOpen);
  const searchResults = useTicketStore((s) => s.searchResults);
  const searchLoading = useTicketStore((s) => s.searchLoading);
  const tickets = useTicketStore((s) => s.tickets);
  const openSearchResult = useTicketStore((s) => s.openSearchResult);

  const [panelOpen, setPanelOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchWrapRef = useRef<HTMLDivElement>(null);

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

  // Grouped hits for the results panel (V5-17). `searchResults === null`
  // means ES is unavailable — the queue stays on its client-side filter and
  // the panel stays out of the way entirely.
  const query = globalSearch.trim();
  const groups = useMemo(
    () => (searchResults ? groupSearchHits(searchResults, tickets) : []),
    [searchResults, tickets],
  );
  const rows = useMemo(() => groups.flatMap((g) => g.hits), [groups]);
  const canShowPanel = query.length > 0 && (searchLoading || searchResults !== null);
  const showPanel = panelOpen && canShowPanel;

  // A new query invalidates the keyboard position; results are re-fetched.
  useEffect(() => {
    setActiveIndex(-1);
  }, [query]);

  // Outside mousedown closes the panel. mousedown, not click: the panel can
  // unmount between the two events and a click listener would miss it
  // (the account menu's V5-14 lesson).
  useEffect(() => {
    if (!panelOpen) return;
    const onDocumentMouseDown = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setPanelOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', onDocumentMouseDown);
    return () => document.removeEventListener('mousedown', onDocumentMouseDown);
  }, [panelOpen]);

  const selectHit = (hit: SearchHit) => {
    openSearchResult(hit);
    setPanelOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setPanelOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (e.key === 'ArrowDown') {
      if (!canShowPanel) return;
      e.preventDefault();
      if (!panelOpen) {
        setPanelOpen(true);
        setActiveIndex(rows.length > 0 ? 0 : -1);
        return;
      }
      if (rows.length > 0) setActiveIndex((i) => (i + 1) % rows.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      if (!showPanel || rows.length === 0) return;
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + rows.length) % rows.length);
      return;
    }
    if (e.key === 'Enter' && showPanel && activeIndex >= 0) {
      const hit = rows[activeIndex];
      if (hit) {
        e.preventDefault();
        selectHit(hit);
      }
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

      <div ref={searchWrapRef} className="relative min-w-0 flex-1 sm:max-w-2xl">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={globalSearch}
          onChange={(e) => {
            const v = e.target.value;
            setGlobalSearch(v);
            if (v.trim()) {
              setPanelOpen(true);
            } else {
              setPanelOpen(false);
              setActiveIndex(-1);
            }
          }}
          onFocus={() => {
            if (canShowPanel) setPanelOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={t('shell.searchTickets')}
          className="input-base !pl-9 !pr-16"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={RESULTS_LISTBOX_ID}
          aria-autocomplete="list"
          aria-activedescendant={
            showPanel && activeIndex >= 0
              ? `${RESULTS_LISTBOX_ID}-opt-${activeIndex}`
              : undefined
          }
          autoComplete="off"
        />
        <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 sm:block">
          ⌘K
        </kbd>
        {showPanel && (
          <SearchResultsPanel
            listboxId={RESULTS_LISTBOX_ID}
            query={query}
            groups={groups}
            loading={searchLoading}
            activeIndex={activeIndex}
            onSelect={selectHit}
            onHover={setActiveIndex}
          />
        )}
      </div>

      {/* ml-auto: the search box is capped at max-w-2xl, so without this the
          leftover flex space would strand the action group mid-header
          instead of at the corner (measured: ~150 px at 1280 px wide). */}
      <button
        type="button"
        className="btn-primary ml-auto shrink-0"
        onClick={() => setCreateModalOpen(true)}
        aria-label={t('shell.newTicket')}
        title={t('shell.newTicket')}
      >
        <Plus size={16} /> <span className="hidden sm:inline">{t('shell.newTicket')}</span>
      </button>

      {/* Furthest right in the header (owner request, 2026-12-11): the bell
          reads as the corner notification anchor, not a toolbar item next
          to the primary action. Its dropdown is anchored right-0 on this
          wrapper, so it keeps opening flush to the header's right edge. */}
      <NotificationsBell />
    </header>
  );
}
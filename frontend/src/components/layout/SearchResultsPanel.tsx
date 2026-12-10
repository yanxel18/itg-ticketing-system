import { useEffect } from 'react';
import { clsx } from 'clsx';
import {
  Database,
  History,
  Route,
  Ticket,
  UserRound,
  Users,
  Workflow,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { SearchHit } from '../../api/modules/search';
import type { SearchDocType, SearchHitGroup } from '../../store/searchResults';

const GROUP_ICONS: Record<SearchDocType, typeof Ticket> = {
  ticket: Ticket,
  user: UserRound,
  team: Users,
  macro: Workflow,
  routing: Route,
  reference: Database,
  audit: History,
};

const GROUP_LABEL_KEYS: Record<SearchDocType, string> = {
  ticket: 'search.groupTicket',
  user: 'search.groupUser',
  team: 'search.groupTeam',
  macro: 'search.groupMacro',
  routing: 'search.groupRouting',
  reference: 'search.groupReference',
  audit: 'search.groupAudit',
};

interface SearchResultsPanelProps {
  /** id of the listbox; the search input references it via aria-controls. */
  listboxId: string;
  query: string;
  groups: SearchHitGroup[];
  loading: boolean;
  /** Flat keyboard-active option index across all groups; -1 = none. */
  activeIndex: number;
  onSelect: (hit: SearchHit) => void;
  onHover: (flatIndex: number) => void;
}

/**
 * Global search results dropdown (TODO_V5 #V5-17 frontend half).
 *
 * Groups render in SEARCH_DOC_TYPES order and empty groups never appear —
 * the server already filtered hits by the caller's effective permissions,
 * so a missing group is the correct rendering of "you may not see that
 * type", not an error state. Ticket/audit hits are pre-filtered to tickets
 * the caller can actually open by `groupSearchHits`.
 *
 * Accessibility follows the APG combobox-with-listbox pattern: the input
 * keeps focus, options are announced through `aria-activedescendant`, and
 * each group carries an `aria-label` (its visual header is decorative and
 * `aria-hidden`).
 */
export default function SearchResultsPanel({
  listboxId,
  query,
  groups,
  loading,
  activeIndex,
  onSelect,
  onHover,
}: SearchResultsPanelProps) {
  const { t } = useTranslation();
  const total = groups.reduce((n, g) => n + g.hits.length, 0);

  // Keep the keyboard-active option in view as the user walks the list.
  useEffect(() => {
    if (activeIndex < 0) return;
    document
      .getElementById(`${listboxId}-opt-${activeIndex}`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, listboxId]);

  if (loading) {
    return (
      <div className="absolute left-0 right-0 top-full z-40 mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-500 shadow-lg">
        {t('search.loading')}
      </div>
    );
  }

  if (total === 0) {
    // Never a blank dead end (ui-ux-pro-max): say what happened and how to
    // recover. Hits that exist but belong to tickets outside the caller's
    // queue are filtered out upstream, so this can mean "no matches" or
    // "nothing you may see" — both are honestly reported this way.
    return (
      <div className="absolute left-0 right-0 top-full z-40 mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2.5 shadow-lg">
        <div className="text-xs font-medium text-slate-700">
          {t('search.empty', { query })}
        </div>
        <div className="mt-0.5 text-[11px] text-slate-400">{t('search.emptyHint')}</div>
      </div>
    );
  }

  // Flat index of each option across all groups, for keyboard navigation
  // and aria-activedescendant.
  const offsets: number[] = [];
  let acc = 0;
  for (const g of groups) {
    offsets.push(acc);
    acc += g.hits.length;
  }

  return (
    <div className="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
      <div
        id={listboxId}
        role="listbox"
        aria-label={t('search.resultsAria')}
        className="max-h-96 overflow-y-auto py-1"
      >
        {groups.map((group, gi) => {
          const Icon = GROUP_ICONS[group.type];
          const label = t(GROUP_LABEL_KEYS[group.type]);
          return (
            <div key={group.type} role="group" aria-label={label}>
              <div
                aria-hidden="true"
                className="flex items-center gap-1.5 px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400"
              >
                <Icon size={11} className="shrink-0" />
                {label}
                <span className="font-normal">({group.hits.length})</span>
              </div>
              {group.hits.map((hit, i) => {
                const index = offsets[gi] + i;
                return (
                  <div
                    key={`${hit.type}:${hit.id}:${index}`}
                    id={`${listboxId}-opt-${index}`}
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseEnter={() => onHover(index)}
                    onClick={() => onSelect(hit)}
                    className={clsx(
                      'flex cursor-pointer items-center gap-2 px-3 py-1.5 text-xs',
                      index === activeIndex ? 'bg-indigo-50' : 'hover:bg-slate-50',
                    )}
                  >
                    <Icon size={13} className="shrink-0 text-slate-400" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-800">
                        {hit.title}
                      </span>
                      {hit.snippet && (
                        <span className="block truncate text-[11px] text-slate-400">
                          {hit.snippet}
                        </span>
                      )}
                    </span>
                    <RowBadges hit={hit} />
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="border-t border-slate-100 px-3 py-1.5 text-[10px] text-slate-400">
        {t('search.keyboardHint')}
      </div>
    </div>
  );
}

/** Trailing metadata per doc type: ticket status/priority, audit/macro refs. */
function RowBadges({ hit }: { hit: SearchHit }) {
  const { t } = useTranslation();
  if (hit.type === 'ticket' && (hit.status || hit.priority)) {
    return (
      <span className="flex shrink-0 items-center gap-1">
        {hit.status && (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
            {t(`status.${hit.status.toLowerCase()}`)}
          </span>
        )}
        {hit.priority && (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
            {t(`priority.${hit.priority.toLowerCase()}`)}
          </span>
        )}
      </span>
    );
  }
  if ((hit.type === 'audit' || hit.type === 'macro') && hit.ref) {
    return (
      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
        {hit.type === 'macro' ? `/${hit.ref}` : hit.ref}
      </span>
    );
  }
  return null;
}

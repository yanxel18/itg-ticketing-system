import { useState } from 'react';
import { clsx } from 'clsx';
import { MessageSquare, Tag as TagIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore, selectFilteredTickets } from '../../store/useTicketStore';
import { hasPermission } from '../../store/permissions';
import TicketQueueSkeleton from './TicketQueueSkeleton';
import { type TicketPriority, type TicketStatus } from '../../types/ticketing';

export const PRIORITY_STYLES: Record<TicketPriority, string> = {
  critical: 'bg-red-50 text-red-700 border-red-200',
  high: 'bg-orange-50 text-orange-700 border-orange-200',
  medium: 'bg-amber-50 text-amber-700 border-amber-200',
  low: 'bg-slate-100 text-slate-700 border-slate-200',
};

export const STATUS_STYLES: Record<TicketStatus, string> = {
  open: 'bg-blue-50 text-blue-700 border-blue-200',
  in_progress: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  pending_customer: 'bg-purple-50 text-purple-700 border-purple-200',
  escalated: 'bg-red-50 text-red-700 border-red-200',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-200',
};

const PILL_STATUSES: TicketStatus[] = ['open', 'in_progress', 'escalated', 'resolved'];

function StatusPills({
  statusPills,
  setStatusPills,
}: {
  statusPills: 'all' | TicketStatus[];
  setStatusPills: (pills: 'all' | TicketStatus[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-1">
      <button
        type="button"
        onClick={() => setStatusPills('all')}
        className={clsx(
          'rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors',
          statusPills === 'all'
            ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
            : 'border-slate-200 text-slate-500 hover:border-slate-300',
        )}
      >
        {t('queue.all')}
      </button>
      {PILL_STATUSES.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => {
            const current = statusPills === 'all' ? [] : statusPills;
            const next = current.includes(s) ? current.filter((x) => x !== s) : [...current, s];
            setStatusPills(next.length === 0 ? 'all' : next);
          }}
          className={clsx(
            'rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors',
            statusPills !== 'all' && statusPills.includes(s)
              ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
              : 'border-slate-200 text-slate-500 hover:border-slate-300',
          )}
        >
          {t(`status.${s}`)}
        </button>
      ))}
    </div>
  );
}

function SlaBadge({ minutes }: { minutes: number }) {
  const { t } = useTranslation();
  const breached = minutes < 0;
  const abs = Math.abs(minutes);
  const label = breached ? `-${abs}m` : `${abs}m`;
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums',
        breached
          ? 'border-red-300 bg-red-50 text-red-700'
          : minutes <= 30
            ? 'border-amber-300 bg-amber-50 text-amber-700'
            : 'border-emerald-200 bg-emerald-50 text-emerald-700',
      )}
      title={breached ? t('ticket.slaBreached') : t('ticket.slaRemaining')}
    >
      {label}
    </span>
  );
}

export default function TicketQueueTable() {
  const state = useTicketStore();
  const tickets = selectFilteredTickets(state);
  const {
    filters,
    setColumnFilter,
    setStatusPills,
    bulkSelection,
    toggleBulkSelection,
    setBulkSelection,
    selectTicket,
    agents,
    slaAtRiskThresholdMinutes: threshold,
    ticketsLoading,
  } = state;

  const [bulkTag, setBulkTag] = useState('');
  const [bulkNote, setBulkNote] = useState('');
  const { t } = useTranslation();

  // V5-15: bulk tag writes go through updateTicket (ticket.update) and the
  // bulk note writes INTERNAL comments (comment.readInternal). Sessions
  // lacking the permission get neither the checkbox column nor the bar —
  // an offer that can only 403 is noise, not a feature.
  const canBulk = hasPermission(state.currentUser.permissions, 'ticket.update');
  const canNote = hasPermission(state.currentUser.permissions, 'comment.readInternal');
  const canSelect = canBulk || canNote;

  const allSelected = tickets.length > 0 && tickets.every((t) => bulkSelection.includes(t.id));

  return (
    <div className="px-4 pb-4">
      {canSelect && bulkSelection.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2">
          <span className="text-xs font-medium text-indigo-800">{t('queue.selectedCount', { count: bulkSelection.length })}</span>
          {canBulk && (
            <div className="flex items-center gap-1.5">
              <TagIcon size={13} className="text-indigo-500" />
              <input
                type="text"
                value={bulkTag}
                onChange={(e) => setBulkTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && bulkTag.trim()) {
                    state.bulkApplyTag(bulkTag);
                    setBulkTag('');
                  }
                }}
                placeholder={t('queue.bulkTag')}
                className="input-base !w-32 !py-1 text-xs"
              />
            </div>
          )}
          {canNote && (
            <div className="flex flex-1 items-center gap-1.5">
              <MessageSquare size={13} className="text-indigo-500" />
              <input
                type="text"
                value={bulkNote}
                onChange={(e) => setBulkNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && bulkNote.trim()) {
                    state.bulkAddNote(bulkNote);
                    setBulkNote('');
                  }
                }}
                placeholder={t('queue.bulkNote')}
                className="input-base !py-1 text-xs"
              />
            </div>
          )}
          <button type="button" className="btn-secondary !py-1 text-xs" onClick={() => setBulkSelection([])}>
            {t('queue.clear')}
          </button>
        </div>
      )}

      {/* Mobile: stacked ticket cards with a dedicated filter bar (no horizontal scrolling) */}
      <div className="md:hidden">
        <div className="mb-3 space-y-2 rounded-lg border border-slate-200 bg-white p-3">
          <input
            type="text"
            value={filters.idSubject}
            onChange={(e) => setColumnFilter('idSubject', e.target.value)}
            placeholder={t('queue.filterIdSubject')}
            className="input-base text-xs"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={filters.requesterDept}
              onChange={(e) => setColumnFilter('requesterDept', e.target.value)}
              placeholder={t('queue.filterRequesterDept')}
              className="input-base min-w-0 flex-1 text-xs"
            />
            <input
              type="text"
              value={filters.assetEnv}
              onChange={(e) => setColumnFilter('assetEnv', e.target.value)}
              placeholder={t('queue.filterAssetEnv')}
              className="input-base min-w-0 flex-1 text-xs"
            />
          </div>
          <StatusPills statusPills={filters.statusPills} setStatusPills={setStatusPills} />
        </div>

        <div className="space-y-2">
          {tickets.map((ticket) => {
            const assignee = agents.find((a) => a.id === ticket.assigneeId);
            const atRisk =
              ticket.status !== 'resolved' && ticket.status !== 'closed' && ticket.slaRemainingMinutes <= threshold;
            return (
              <button
                key={ticket.id}
                type="button"
                onClick={() => selectTicket(ticket.id)}
                className={clsx(
                  'block w-full rounded-lg border border-slate-200 bg-white p-3 text-left transition-colors hover:bg-slate-50',
                  atRisk && 'border-amber-200 bg-amber-50/40',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-indigo-700">{ticket.id}</span>
                  <div className="flex items-center gap-1.5">
                    {ticket.status !== 'resolved' && ticket.status !== 'closed' && <SlaBadge minutes={ticket.slaRemainingMinutes} />}
                    <span className={clsx('rounded-md border px-1.5 py-0.5 text-[10px] font-medium', PRIORITY_STYLES[ticket.priority])}>
                      {t(`priority.${ticket.priority}`)}
                    </span>
                    <span className={clsx('rounded-full border px-2 py-0.5 text-[10px] font-medium', STATUS_STYLES[ticket.status])}>
                      {t(`status.${ticket.status}`)}
                    </span>
                  </div>
                </div>
                <div className="mt-1 truncate text-sm font-medium text-slate-800">{ticket.subject}</div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-200 text-[8px] font-semibold text-slate-600">
                      {ticket.requester.avatarInitials}
                    </span>
                    {ticket.requester.name}
                  </span>
                  <span>{ticket.assignedTeam}</span>
                  <span>{assignee ? assignee.name : t('common.unassigned')}</span>
                  {ticket.tags.map((tag) => (
                    <span key={tag} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                      #{tag}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
          {tickets.length === 0 && (
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-10 text-center text-sm text-slate-400">
              {t('queue.noMatches')}
            </div>
          )}
        </div>
      </div>

      <div className="hidden overflow-hidden rounded-lg border border-slate-200 bg-white md:block">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/60 px-3 py-2">
          <input
            type="text"
            value={filters.idSubject}
            onChange={(e) => setColumnFilter('idSubject', e.target.value)}
            placeholder={t('queue.filterIdSubject')}
            className="input-base w-48 !py-1 text-xs"
          />
          <input
            type="text"
            value={filters.requesterDept}
            onChange={(e) => setColumnFilter('requesterDept', e.target.value)}
            placeholder={t('queue.filterRequester')}
            className="input-base w-48 !py-1 text-xs"
          />
          <input
            type="text"
            value={filters.assetEnv}
            onChange={(e) => setColumnFilter('assetEnv', e.target.value)}
            placeholder={t('queue.filterAssetEnv')}
            className="input-base w-32 !py-1 text-xs"
          />
          <StatusPills statusPills={filters.statusPills} setStatusPills={setStatusPills} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                {canSelect && (
                  <th className="w-8 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() => setBulkSelection(allSelected ? [] : tickets.map((t) => t.id))}
                      className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600"
                      aria-label={t('queue.selectAll')}
                    />
                  </th>
                )}
                <th className="px-3 py-2 font-medium">{t('queue.ticket')}</th>
                <th className="px-3 py-2 font-medium">{t('common.priority')}</th>
                <th className="px-3 py-2 font-medium">{t('common.requester')}</th>
                <th className="px-3 py-2 font-medium">{t('queue.assignment')}</th>
                <th className="px-3 py-2 font-medium">SLA</th>
                <th className="px-3 py-2 font-medium">{t('common.status')}</th>
              </tr>
            </thead>
          <tbody>
            {ticketsLoading && (
              // Skeletons only, not "skeletons plus the empty-state row":
              // showing "no matches" while data is still loading tells the
              // user something that is not yet true.
              <TicketQueueSkeleton />
            )}
            {tickets.map((ticket) => {
              const assignee = agents.find((a) => a.id === ticket.assigneeId);
              const atRisk = ticket.status !== 'resolved' && ticket.status !== 'closed' && ticket.slaRemainingMinutes <= threshold;
              return (
                <tr
                  key={ticket.id}
                  onClick={() => selectTicket(ticket.id)}
                  className={clsx(
                    'cursor-pointer border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50',
                    atRisk && 'bg-amber-50/40',
                  )}
                >
                  {canSelect && (
                    <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={bulkSelection.includes(ticket.id)}
                        onChange={() => toggleBulkSelection(ticket.id)}
                        className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600"
                        aria-label={t('queue.selectTicket', { id: ticket.id })}
                      />
                    </td>
                  )}
                  <td className="max-w-md px-3 py-2.5">
                    <div className="font-mono text-xs font-semibold text-indigo-700">{ticket.id}</div>
                    <div className="truncate text-sm font-medium text-slate-800">{ticket.subject}</div>
                    <div className="truncate text-xs text-slate-400">{ticket.description}</div>
                    {ticket.tags.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {ticket.tags.map((tag) => (
                          <span key={tag} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={clsx('inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium', PRIORITY_STYLES[ticket.priority])}>
                      {t(`priority.${ticket.priority}`)}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-600">
                        {ticket.requester.avatarInitials}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-slate-700">{ticket.requester.name}</div>
                        <div className="truncate text-[11px] text-slate-400">{ticket.requester.department}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="text-xs text-slate-700">{ticket.assignedTeam}</div>
                    <div className="text-[11px] text-slate-400">{assignee ? assignee.name : t('common.unassigned')}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    {ticket.status === 'resolved' || ticket.status === 'closed' ? (
                      <span className="text-[11px] text-slate-400">—</span>
                    ) : (
                      <SlaBadge minutes={ticket.slaRemainingMinutes} />
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={clsx('inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium', STATUS_STYLES[ticket.status])}>
                      {t(`status.${ticket.status}`)}
                    </span>
                  </td>
                </tr>
              );
            })}
            {tickets.length === 0 && !ticketsLoading && (
              <tr>
                <td colSpan={canSelect ? 7 : 6} className="px-3 py-10 text-center text-sm text-slate-400">
                  {t('queue.noMatches')}
                </td>
              </tr>
            )}
          </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
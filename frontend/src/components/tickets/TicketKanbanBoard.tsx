import { useState } from 'react';
import { clsx } from 'clsx';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore, selectFilteredTickets } from '../../store/useTicketStore';
import { hasPermission } from '../../store/permissions';
import { Skeleton } from '../common/Skeleton';
import { type TicketPriority, type TicketStatus } from '../../types/ticketing';

const BOARD_COLUMNS: { status: TicketStatus; accent: string }[] = [
  { status: 'open', accent: 'border-t-blue-400' },
  { status: 'in_progress', accent: 'border-t-indigo-400' },
  { status: 'pending_customer', accent: 'border-t-purple-400' },
  { status: 'escalated', accent: 'border-t-red-400' },
  { status: 'resolved', accent: 'border-t-emerald-400' },
];

const PRIORITY_DOT: Record<TicketPriority, string> = {
  critical: 'bg-red-500',
  high: 'bg-orange-500',
  medium: 'bg-amber-400',
  low: 'bg-slate-400',
};

export default function TicketKanbanBoard() {
  const state = useTicketStore();
  const tickets = selectFilteredTickets(state);
  const [quickTitles, setQuickTitles] = useState<Partial<Record<TicketStatus, string>>>({});
  const { t } = useTranslation();

  const boardStatuses = BOARD_COLUMNS;

  // V5-15: moving a card and quick-creating into a chosen column are both
  // status writes (`updateTicket` → 403 without ticket.update), so the board
  // hides them rather than offering an action that fails. Cards stay
  // clickable — the detail drawer opens in read-only mode for such sessions.
  const canUpdate = hasPermission(state.currentUser.permissions, 'ticket.update');

  return (
    <div className="flex gap-3 overflow-x-auto px-4 pb-4">
      {boardStatuses.map(({ status, accent }) => {
        const columnTickets = tickets.filter((t) => t.status === status);
        const columnLabel = t(`status.${status}`);
        return (
          <div key={status} className={clsx('flex w-72 shrink-0 flex-col rounded-lg border border-slate-200 border-t-2 bg-slate-100/60', accent)}>
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">{columnLabel}</span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-500">
                {columnTickets.length}
              </span>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto px-2 pb-2 max-h-[calc(100dvh-300px)]">
              {/* Placeholder cards while the queue loads (TODO_V2 #13), so the
                  columns are already the right shape instead of appearing
                  empty and then filling in. */}
              {state.ticketsLoading &&
                Array.from({ length: 2 }, (_, i) => (
                  <div key={`skeleton-${i}`} className="rounded-md border border-slate-200 bg-white p-2.5">
                    <Skeleton className="h-2.5 w-16" />
                    <Skeleton className="mt-2 h-3 w-full" />
                    <Skeleton className="mt-1.5 h-2.5 w-2/3" />
                  </div>
                ))}
              {columnTickets.map((ticket) => (
                <div
                  key={ticket.id}
                  onClick={() => state.selectTicket(ticket.id)}
                  className="cursor-pointer rounded-md border border-slate-200 bg-white p-2.5 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-indigo-700">{ticket.id}</span>
                    <span className={clsx('h-2 w-2 rounded-full', PRIORITY_DOT[ticket.priority])} title={t(`priority.${ticket.priority}`)} />
                  </div>
                  <div className="mt-1 line-clamp-2 text-xs font-medium text-slate-800">{ticket.subject}</div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="font-mono text-[10px] text-slate-400">{ticket.affectedAssetId}</span>
                    {ticket.status !== 'resolved' && (
                      <span
                        className={clsx(
                          'font-mono text-[10px] tabular-nums',
                          ticket.slaRemainingMinutes < 0
                            ? 'font-semibold text-red-600'
                            : ticket.slaRemainingMinutes <= state.slaAtRiskThresholdMinutes
                              ? 'text-amber-600'
                              : 'text-slate-400',
                        )}
                      >
                        {ticket.slaRemainingMinutes < 0 ? `-${Math.abs(ticket.slaRemainingMinutes)}m` : `${ticket.slaRemainingMinutes}m`}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5">
                    {canUpdate ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          state.moveTicketStatus(ticket.id, -1, boardStatuses.map((c) => c.status));
                        }}
                        className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                        aria-label={t('kanban.moveLeft')}
                      >
                        <ChevronLeft size={13} />
                      </button>
                    ) : (
                      <span className="w-5" aria-hidden="true" />
                    )}
                    <span className="truncate px-1 text-[10px] text-slate-400">{ticket.assignedTeam}</span>
                    {canUpdate ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          state.moveTicketStatus(ticket.id, 1, boardStatuses.map((c) => c.status));
                        }}
                        className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                        aria-label={t('kanban.moveRight')}
                      >
                        <ChevronRight size={13} />
                      </button>
                    ) : (
                      <span className="w-5" aria-hidden="true" />
                    )}
                  </div>
                </div>
              ))}
              {columnTickets.length === 0 && (
                <div className="rounded-md border border-dashed border-slate-300 px-3 py-6 text-center text-[11px] text-slate-400">
                  {t('kanban.noTickets')}
                </div>
              )}
            </div>

            {canUpdate && (
            <div className="border-t border-slate-200 p-2">
              <div className="flex items-center gap-1.5">
                <Plus size={13} className="shrink-0 text-slate-400" />
                <input
                  type="text"
                  value={quickTitles[status] ?? ''}
                  onChange={(e) => setQuickTitles((prev) => ({ ...prev, [status]: e.target.value }))}
                  onKeyDown={(e) => {
                    const value = quickTitles[status];
                    if (e.key === 'Enter' && value && value.trim()) {
                      state.quickCreateTicket(value.trim(), status);
                      setQuickTitles((prev) => ({ ...prev, [status]: '' }));
                    }
                  }}
                  placeholder={t('kanban.addToColumn', { column: columnLabel })}
                  className="input-base !py-1 text-xs"
                />
              </div>
            </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
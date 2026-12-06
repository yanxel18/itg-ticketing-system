import { useState } from 'react';
import { clsx } from 'clsx';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useTicketStore, selectFilteredTickets } from '../../store/useTicketStore';
import { PRIORITY_LABELS, type TicketPriority, type TicketStatus } from '../../types/ticketing';

const BOARD_COLUMNS: { status: TicketStatus; label: string; accent: string }[] = [
  { status: 'open', label: 'Open', accent: 'border-t-blue-400' },
  { status: 'in_progress', label: 'In Progress', accent: 'border-t-indigo-400' },
  { status: 'pending_customer', label: 'Pending Customer', accent: 'border-t-purple-400' },
  { status: 'escalated', label: 'Escalated', accent: 'border-t-red-400' },
  { status: 'resolved', label: 'Resolved', accent: 'border-t-emerald-400' },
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

  const boardStatuses = BOARD_COLUMNS;

  return (
    <div className="flex gap-3 overflow-x-auto px-4 pb-4">
      {boardStatuses.map(({ status, label, accent }) => {
        const columnTickets = tickets.filter((t) => t.status === status);
        return (
          <div key={status} className={clsx('flex w-72 shrink-0 flex-col rounded-lg border border-slate-200 border-t-2 bg-slate-100/60', accent)}>
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-500">
                {columnTickets.length}
              </span>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto px-2 pb-2 max-h-[calc(100dvh-300px)]">
              {columnTickets.map((t) => (
                <div
                  key={t.id}
                  onClick={() => state.selectTicket(t.id)}
                  className="cursor-pointer rounded-md border border-slate-200 bg-white p-2.5 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-indigo-700">{t.id}</span>
                    <span className={clsx('h-2 w-2 rounded-full', PRIORITY_DOT[t.priority])} title={PRIORITY_LABELS[t.priority]} />
                  </div>
                  <div className="mt-1 line-clamp-2 text-xs font-medium text-slate-800">{t.subject}</div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="font-mono text-[10px] text-slate-400">{t.affectedAssetId}</span>
                    {t.status !== 'resolved' && (
                      <span
                        className={clsx(
                          'font-mono text-[10px] tabular-nums',
                          t.slaRemainingMinutes < 0
                            ? 'font-semibold text-red-600'
                            : t.slaRemainingMinutes <= state.slaAtRiskThresholdMinutes
                              ? 'text-amber-600'
                              : 'text-slate-400',
                        )}
                      >
                        {t.slaRemainingMinutes < 0 ? `-${Math.abs(t.slaRemainingMinutes)}m` : `${t.slaRemainingMinutes}m`}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        state.moveTicketStatus(t.id, -1, boardStatuses.map((c) => c.status));
                      }}
                      className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                      aria-label="Move left"
                    >
                      <ChevronLeft size={13} />
                    </button>
                    <span className="truncate px-1 text-[10px] text-slate-400">{t.assignedTeam}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        state.moveTicketStatus(t.id, 1, boardStatuses.map((c) => c.status));
                      }}
                      className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                      aria-label="Move right"
                    >
                      <ChevronRight size={13} />
                    </button>
                  </div>
                </div>
              ))}
              {columnTickets.length === 0 && (
                <div className="rounded-md border border-dashed border-slate-300 px-3 py-6 text-center text-[11px] text-slate-400">
                  No tickets
                </div>
              )}
            </div>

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
                  placeholder={`Add ticket to ${label}…`}
                  className="input-base !py-1 text-xs"
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
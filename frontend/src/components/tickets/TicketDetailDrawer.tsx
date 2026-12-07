import { useState } from 'react';
import { clsx } from 'clsx';
import { formatDistanceToNow } from 'date-fns';
import {
  CheckSquare,
  History,
  ListChecks,
  Plus,
  Server,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useTicketStore } from '../../store/useTicketStore';
import InlineEditableText from '../common/InlineEditableText';
import ConversationThread from './ConversationThread';
import {
  CATEGORIES,
  ENVIRONMENTS,
  PRIORITIES,
  PRIORITY_LABELS,
  STATUSES,
  STATUS_LABELS,
  type EnterpriseTicket,
  type Environment,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from '../../types/ticketing';

/**
 * Text/number input that keeps a local draft while typing and commits the
 * value on blur (or Enter). Persisting on every keystroke would fire one API
 * mutation + full queue refresh per character and let slow refreshes clobber
 * in-progress typing (self-review finding, v2 #7).
 */
function DraftInput({
  committed,
  onCommit,
  auditTransform,
  className,
  placeholder,
  type = 'text',
}: {
  committed: string;
  onCommit: (value: string) => void;
  /** Optional raw→stored transform (e.g. uppercase assets); audit uses the stored value. */
  auditTransform?: (raw: string) => string;
  className: string;
  placeholder?: string;
  type?: string;
}) {
  const [draft, setDraft] = useState(committed);
  const [focused, setFocused] = useState(false);
  // While not focused, follow the committed value (server refreshes, etc.).
  const shown = focused ? draft : committed;
  return (
    <input
      type={type}
      value={shown}
      placeholder={placeholder}
      className={className}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const next = auditTransform ? auditTransform(draft) : draft;
        if (next !== committed) onCommit(next);
        setDraft(next);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

/** Blur-commit textarea for resolution notes (same rationale as DraftInput). */
function DraftTextarea({
  committed,
  onCommit,
  placeholder,
  className,
}: {
  committed: string;
  onCommit: (value: string) => void;
  placeholder?: string;
  className: string;
}) {
  const [draft, setDraft] = useState(committed);
  const [focused, setFocused] = useState(false);
  const shown = focused ? draft : committed;
  return (
    <textarea
      value={shown}
      placeholder={placeholder}
      className={className}
      rows={4}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        if (draft !== committed) onCommit(draft);
        setDraft(draft);
      }}
    />
  );
}

export default function TicketDetailDrawer() {
  const selectedTicketId = useTicketStore((s) => s.selectedTicketId);
  const ticket = useTicketStore((s) => s.tickets.find((t) => t.id === s.selectedTicketId));
  const selectTicket = useTicketStore((s) => s.selectTicket);
  const agents = useTicketStore((s) => s.agents);
  const pushToast = useTicketStore((s) => s.pushToast);
  const updateTicketField = useTicketStore((s) => s.updateTicketField);

  const [newTag, setNewTag] = useState('');
  const [newSubtask, setNewSubtask] = useState('');

  if (!selectedTicketId || !ticket) return null;

  // Route every field edit through the store action so changes are persisted
  // via the API when connected (v2 #7) — never mutate state directly here.
  const update = (patch: Partial<EnterpriseTicket>, auditMsg: string) => {
    (Object.keys(patch) as (keyof EnterpriseTicket)[]).forEach((key) => {
      const value = patch[key];
      if (value !== undefined) {
        updateTicketField(ticket.id, key, value, auditMsg);
      }
    });
  };

  const doneCount = ticket.subtasks.filter((s) => s.completed).length;
  const showResolution = ticket.status === 'resolved' || ticket.status === 'closed';

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30" onClick={() => selectTicket(null)} />
      <div className="relative flex h-full w-full max-w-5xl flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="shrink-0 rounded-md bg-indigo-50 px-2 py-1 font-mono text-xs font-semibold text-indigo-700">
              {ticket.id}
            </span>
            <span className="truncate text-xs text-slate-400">
              Opened {formatDistanceToNow(new Date(ticket.createdAt), { addSuffix: true })} · {ticket.category}
            </span>
          </div>
          <button
            type="button"
            onClick={() => selectTicket(null)}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close drawer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body: 65 / 35 split on desktop; stacked full-width on mobile */}
        <div className="flex flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          {/* Left column */}
          <div className="flex w-full flex-col border-slate-200 p-5 lg:w-[65%] lg:overflow-y-auto lg:border-r">
            <InlineEditableText
              value={ticket.subject}
              onSave={(v) => {
                update({ subject: v }, `Subject changed to "${v}"`);
                pushToast('Subject updated', 'success');
              }}
              className="!px-0 text-lg font-semibold text-slate-900"
            />

            <div className="mt-4">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Incident Description</div>
              <InlineEditableText
                value={ticket.description}
                multiline
                onSave={(v) => {
                  update({ description: v }, 'Description updated');
                  pushToast('Description saved', 'success');
                }}
                className="!px-0 text-sm leading-relaxed text-slate-600"
              />
            </div>

            <div className="mt-6 flex-1">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Conversation</div>
              <ConversationThread ticket={ticket} />
            </div>
          </div>

          {/* Right column */}
          <div className="flex w-full flex-col gap-5 border-t border-slate-200 p-5 lg:w-[35%] lg:overflow-y-auto lg:border-t-0">
            {/* Properties */}
            <section>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                <Server size={12} /> Properties
              </div>
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Status</label>
                  <select
                    value={ticket.status}
                    onChange={(e) => {
                      update({ status: e.target.value as TicketStatus }, `Status changed → ${e.target.value}`);
                      pushToast(`Status set to ${STATUS_LABELS[e.target.value as TicketStatus]}`, 'success');
                    }}
                    className="input-base text-xs"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Priority</label>
                  <select
                    value={ticket.priority}
                    onChange={(e) => {
                      update({ priority: e.target.value as TicketPriority }, `Priority changed → ${e.target.value}`);
                      pushToast(`Priority set to ${PRIORITY_LABELS[e.target.value as TicketPriority]}`, 'success');
                    }}
                    className="input-base text-xs"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Category</label>
                  <select
                    value={ticket.category}
                    onChange={(e) => {
                      update({ category: e.target.value as TicketCategory }, `Category changed → ${e.target.value}`);
                    }}
                    className="input-base text-xs"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Assignee</label>
                  <select
                    value={ticket.assigneeId ?? ''}
                    onChange={(e) => {
                      const agent = agents.find((a) => a.id === e.target.value);
                      update(
                        { assigneeId: e.target.value || null },
                        agent ? `Assigned to ${agent.name}` : 'Unassigned',
                      );
                      pushToast(agent ? `Assigned to ${agent.name}` : 'Ticket unassigned', 'info');
                    }}
                    className="input-base text-xs"
                  >
                    <option value="">Unassigned</option>
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Assigned Team</label>
                  <DraftInput
                    committed={ticket.assignedTeam}
                    onCommit={(v) => update({ assignedTeam: v }, `Team set to ${v}`)}
                    className="input-base text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Affected Asset / Hostname</label>
                  <DraftInput
                    committed={ticket.affectedAssetId}
                    onCommit={(v) => update({ affectedAssetId: v }, `Asset set to ${v}`)}
                    auditTransform={(raw) => raw.toUpperCase()}
                    className="input-base font-mono text-xs"
                    placeholder="DB-PROD-CLUSTER-02"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Environment</label>
                  <select
                    value={ticket.environment}
                    onChange={(e) => update({ environment: e.target.value as Environment }, `Environment → ${e.target.value}`)}
                    className="input-base text-xs"
                  >
                    {ENVIRONMENTS.map((env) => (
                      <option key={env} value={env}>
                        {env}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">SLA Remaining (minutes)</label>
                  <DraftInput
                    committed={String(ticket.slaRemainingMinutes)}
                    onCommit={(v) => update({ slaRemainingMinutes: Number(v) }, `SLA override → ${v}m`)}
                    type="number"
                    className="input-base font-mono text-xs tabular-nums"
                  />
                  <p className="mt-0.5 text-[10px] text-slate-400">Target: {ticket.slaTargetMinutes}m · negative = breached</p>
                </div>

                {/* Tags */}
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Tags</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ticket.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600"
                      >
                        #{tag}
                        <button
                          type="button"
                          onClick={() => useTicketStore.getState().removeTagFromTicket(ticket.id, tag)}
                          className="text-slate-400 hover:text-red-500"
                          aria-label={`Remove tag ${tag}`}
                        >
                          <X size={10} />
                        </button>
                      </span>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newTag.trim()) {
                        useTicketStore.getState().addTagToTicket(ticket.id, newTag);
                        setNewTag('');
                        pushToast('Tag added', 'success');
                      }
                    }}
                    placeholder="Add tag + Enter"
                    className="input-base mt-1.5 text-xs"
                  />
                </div>
              </div>
            </section>

            {/* Subtasks */}
            <section>
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <ListChecks size={12} /> Remediation Checklist
                </div>
                <span className="text-[11px] tabular-nums text-slate-400">
                  {doneCount}/{ticket.subtasks.length}
                </span>
              </div>
              <div className="space-y-1">
                {ticket.subtasks.map((st) => (
                  <div key={st.id} className="group flex items-center gap-2 rounded-md px-1 py-1 hover:bg-slate-50">
                    <button
                      type="button"
                      onClick={() => useTicketStore.getState().toggleSubtask(ticket.id, st.id)}
                      className="text-slate-400 transition-colors hover:text-indigo-600"
                      aria-label={st.completed ? 'Mark incomplete' : 'Mark complete'}
                    >
                      {st.completed ? <CheckSquare size={15} className="text-emerald-600" /> : <Square size={15} />}
                    </button>
                    <span className={clsx('flex-1 text-xs', st.completed ? 'text-slate-400 line-through' : 'text-slate-700')}>
                      {st.title}
                    </span>
                    <span className="text-[10px] text-slate-300">{st.assigneeName}</span>
                    <button
                      type="button"
                      onClick={() => useTicketStore.getState().removeSubtask(ticket.id, st.id)}
                      className="opacity-0 transition-opacity group-hover:opacity-100"
                      aria-label="Remove subtask"
                    >
                      <Trash2 size={12} className="text-slate-400 hover:text-red-500" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <Plus size={13} className="shrink-0 text-slate-400" />
                <input
                  type="text"
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newSubtask.trim()) {
                      useTicketStore.getState().addSubtask(ticket.id, newSubtask);
                      setNewSubtask('');
                    }
                  }}
                  placeholder="Add subtask + Enter"
                  className="input-base text-xs"
                />
              </div>
            </section>

            {/* Resolution */}
            <section
              className={clsx(
                'rounded-lg border p-3',
                showResolution ? 'border-emerald-300 bg-emerald-50/50' : 'border-slate-200',
              )}
            >
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Root Cause / Resolution Notes
              </div>
              <DraftTextarea
                committed={ticket.resolutionNotes}
                onCommit={(v) => update({ resolutionNotes: v }, 'Resolution notes updated')}
                placeholder="Document root cause, fix, and prevention steps…"
                className="input-base resize-y text-xs"
              />
            </section>

            {/* Audit trail */}
            <section>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                <History size={12} /> Audit Trail
              </div>
              <div className="space-y-2">
                {[...ticket.auditLogs].reverse().map((log) => (
                  <div key={log.id} className="flex gap-2 text-[11px]">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
                    <div>
                      <div className="text-slate-600">{log.actionSummary}</div>
                      <div className="text-slate-400">
                        {log.actorName} · {formatDistanceToNow(new Date(log.timestamp), { addSuffix: true })}
                      </div>
                    </div>
                  </div>
                ))}
                {ticket.auditLogs.length === 0 && <div className="text-[11px] italic text-slate-400">No audit entries yet.</div>}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
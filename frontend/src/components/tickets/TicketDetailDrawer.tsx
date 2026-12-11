import { useState } from 'react';
import { clsx } from 'clsx';
import { formatRelativeTime } from '../../i18n';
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
import { hasPermission } from '../../store/permissions';
import { useTranslation } from 'react-i18next';
import InlineEditableText from '../common/InlineEditableText';
import ConversationThread from './ConversationThread';
import { PRIORITY_STYLES, STATUS_STYLES } from './TicketQueueTable';
import {
  CATEGORIES,
  ENVIRONMENTS,
  PRIORITIES,
  STATUSES,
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
  const onlineUserIds = useTicketStore((s) => s.onlineUserIds);
  const pushToast = useTicketStore((s) => s.pushToast);
  const updateTicketField = useTicketStore((s) => s.updateTicketField);

  const [newTag, setNewTag] = useState('');
  const [newSubtask, setNewSubtask] = useState('');
  const { t } = useTranslation();

  // V5-15: read-only mode for sessions without the write permissions —
  // every control below is gated on the session's effective permissions
  // (requesters lack ticket.update / subtask.manage), never on the role.
  // Read-only values render as plain text or badges, not disabled controls.
  const permissions = useTicketStore((s) => s.currentUser.permissions);
  const canUpdate = hasPermission(permissions, 'ticket.update');
  const canManageSubtasks = hasPermission(permissions, 'subtask.manage');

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
              {t('ticket.opened', { when: formatRelativeTime(new Date(ticket.createdAt)) })} · {t(`category.${ticket.category}`)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => selectTicket(null)}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            aria-label={t('ticket.closeDrawer')}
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
              readOnly={!canUpdate}
              onSave={(v) => {
                update({ subject: v }, `Subject changed to "${v}"`);
                pushToast(t('ticket.subjectUpdated'), 'success');
              }}
              className="!px-0 text-lg font-semibold text-slate-900"
            />

            <div className="mt-4">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t('ticket.incidentDescription')}</div>
              <InlineEditableText
                value={ticket.description}
                readOnly={!canUpdate}
                multiline
                onSave={(v) => {
                  update({ description: v }, 'Description updated');
                  pushToast(t('ticket.descriptionSaved'), 'success');
                }}
                className="!px-0 text-sm leading-relaxed text-slate-600"
              />
            </div>

            <div className="mt-6 flex-1">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t('ticket.conversation')}</div>
              <ConversationThread ticket={ticket} />
            </div>
          </div>

          {/* Right column */}
          <div className="flex w-full flex-col gap-5 border-t border-slate-200 p-5 lg:w-[35%] lg:overflow-y-auto lg:border-t-0">
            {/* Properties */}
            <section>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                <Server size={12} /> {t('ticket.properties')}
              </div>
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">{t('common.status')}</label>
                  {canUpdate ? (
                    <select
                      value={ticket.status}
                      onChange={(e) => {
                        update({ status: e.target.value as TicketStatus }, `Status changed → ${e.target.value}`);
                        pushToast(t('ticket.statusSetTo', { status: t(`status.${e.target.value}`) }), 'success');
                      }}
                      className="input-base text-xs"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {t(`status.${s}`)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className={clsx('inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium', STATUS_STYLES[ticket.status])}>
                      {t(`status.${ticket.status}`)}
                    </span>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">{t('common.priority')}</label>
                  {canUpdate ? (
                    <select
                      value={ticket.priority}
                      onChange={(e) => {
                        update({ priority: e.target.value as TicketPriority }, `Priority changed → ${e.target.value}`);
                        pushToast(t('ticket.prioritySetTo', { priority: t(`priority.${e.target.value}`) }), 'success');
                      }}
                      className="input-base text-xs"
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {t(`priority.${p}`)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className={clsx('inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium', PRIORITY_STYLES[ticket.priority])}>
                      {t(`priority.${ticket.priority}`)}
                    </span>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">{t('common.category')}</label>
                  {canUpdate ? (
                    <select
                      value={ticket.category}
                      onChange={(e) => {
                        update({ category: e.target.value as TicketCategory }, `Category changed → ${e.target.value}`);
                      }}
                      className="input-base text-xs"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {t(`category.${c}`)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="px-1.5 py-0.5 text-xs text-slate-700">{t(`category.${ticket.category}`)}</div>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">{t('common.assignee')}</label>
                  {canUpdate ? (
                    <select
                      value={ticket.assigneeId ?? ''}
                      onChange={(e) => {
                        const agent = agents.find((a) => a.id === e.target.value);
                        update(
                          { assigneeId: e.target.value || null },
                          agent ? `Assigned to ${agent.name}` : 'Unassigned',
                        );
                        pushToast(agent ? t('ticket.assignedTo', { name: agent.name }) : t('ticket.unassignedTicket'), 'info');
                      }}
                      className="input-base text-xs"
                    >
                      <option value="">{t('common.unassigned')}</option>
                      {agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {/* V6-4: native <option> cannot hold HTML, so the
                              online dot is a text prefix. */}
                          {onlineUserIds.includes(a.id) ? `● ${a.name}` : a.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="px-1.5 py-0.5 text-xs text-slate-700">
                      {(() => {
                        const assignee = agents.find((a) => a.id === ticket.assigneeId);
                        if (!assignee) return t('common.unassigned');
                        return (
                          <span className="inline-flex items-center gap-1.5">
                            {onlineUserIds.includes(assignee.id) && (
                              <span
                                className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500"
                                role="img"
                                aria-label={t('users.online')}
                                title={t('users.online')}
                              />
                            )}
                            {assignee.name}
                          </span>
                        );
                      })()}
                    </div>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">{t('ticket.assignedTeam')}</label>
                  {canUpdate ? (
                    <DraftInput
                      committed={ticket.assignedTeam}
                      onCommit={(v) => update({ assignedTeam: v }, `Team set to ${v}`)}
                      className="input-base text-xs"
                    />
                  ) : (
                    <div className="px-1.5 py-0.5 text-xs text-slate-700">{ticket.assignedTeam}</div>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">{t('ticket.affectedAsset')}</label>
                  {canUpdate ? (
                    <DraftInput
                      committed={ticket.affectedAssetId}
                      onCommit={(v) => update({ affectedAssetId: v }, `Asset set to ${v}`)}
                      auditTransform={(raw) => raw.toUpperCase()}
                      className="input-base font-mono text-xs"
                      placeholder="DB-PROD-CLUSTER-02"
                    />
                  ) : (
                    <div className="px-1.5 py-0.5 font-mono text-xs text-slate-700">{ticket.affectedAssetId}</div>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">{t('ticket.environment')}</label>
                  {canUpdate ? (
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
                  ) : (
                    <div className="px-1.5 py-0.5 text-xs text-slate-700">{ticket.environment}</div>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">{t('ticket.slaRemainingLabel')}</label>
                  {canUpdate ? (
                    <DraftInput
                      committed={String(ticket.slaRemainingMinutes)}
                      onCommit={(v) => update({ slaRemainingMinutes: Number(v) }, `SLA override → ${v}m`)}
                      type="number"
                      className="input-base font-mono text-xs tabular-nums"
                    />
                  ) : (
                    <div className="px-1.5 py-0.5 font-mono text-xs tabular-nums text-slate-700">{ticket.slaRemainingMinutes}</div>
                  )}
                  <p className="mt-0.5 text-[10px] text-slate-400">{t('ticket.slaTargetHint', { target: ticket.slaTargetMinutes })}</p>
                </div>

                {/* Tags */}
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">{t('common.tags')}</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ticket.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600"
                      >
                        #{tag}
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() => useTicketStore.getState().removeTagFromTicket(ticket.id, tag)}
                            className="text-slate-400 hover:text-red-500"
                            aria-label={t('ticket.removeTag', { tag })}
                          >
                            <X size={10} />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                  {canUpdate && (
                    <input
                      type="text"
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newTag.trim()) {
                          useTicketStore.getState().addTagToTicket(ticket.id, newTag);
                          setNewTag('');
                          pushToast(t('ticket.tagAdded'), 'success');
                        }
                      }}
                      placeholder={t('ticket.addTagPlaceholder')}
                      className="input-base mt-1.5 text-xs"
                    />
                  )}
                </div>
              </div>
            </section>

            {/* Subtasks */}
            <section>
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <ListChecks size={12} /> {t('ticket.remediationChecklist')}
                </div>
                <span className="text-[11px] tabular-nums text-slate-400">
                  {doneCount}/{ticket.subtasks.length}
                </span>
              </div>
              <div className="space-y-1">
                {ticket.subtasks.map((st) => (
                  <div key={st.id} className="group flex items-center gap-2 rounded-md px-1 py-1 hover:bg-slate-50">
                    {canManageSubtasks ? (
                      <button
                        type="button"
                        onClick={() => useTicketStore.getState().toggleSubtask(ticket.id, st.id)}
                        className="text-slate-400 transition-colors hover:text-indigo-600"
                        aria-label={st.completed ? t('ticket.markIncomplete') : t('ticket.markComplete')}
                      >
                        {st.completed ? <CheckSquare size={15} className="text-emerald-600" /> : <Square size={15} />}
                      </button>
                    ) : (
                      <span aria-hidden="true">
                        {st.completed ? <CheckSquare size={15} className="text-emerald-600" /> : <Square size={15} />}
                      </span>
                    )}
                    <span className={clsx('flex-1 text-xs', st.completed ? 'text-slate-400 line-through' : 'text-slate-700')}>
                      {st.title}
                    </span>
                    <span className="text-[10px] text-slate-300">{st.assigneeName}</span>
                    {canManageSubtasks && (
                      <button
                        type="button"
                        onClick={() => useTicketStore.getState().removeSubtask(ticket.id, st.id)}
                        className="opacity-0 transition-opacity group-hover:opacity-100"
                        aria-label={t('ticket.removeSubtask')}
                      >
                        <Trash2 size={12} className="text-slate-400 hover:text-red-500" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {canManageSubtasks && (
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
                    placeholder={t('ticket.addSubtaskPlaceholder')}
                    className="input-base text-xs"
                  />
                </div>
              )}
            </section>

            {/* Resolution */}
            <section
              className={clsx(
                'rounded-lg border p-3',
                showResolution ? 'border-emerald-300 bg-emerald-50/50' : 'border-slate-200',
              )}
            >
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                {t('ticket.resolutionTitle')}
              </div>
              {canUpdate ? (
                <DraftTextarea
                  committed={ticket.resolutionNotes}
                  onCommit={(v) => update({ resolutionNotes: v }, 'Resolution notes updated')}
                  placeholder={t('ticket.resolutionPlaceholder')}
                  className="input-base resize-y text-xs"
                />
              ) : (
                <p className="whitespace-pre-wrap text-xs text-slate-600">
                  {ticket.resolutionNotes || <span className="italic text-slate-400">{t('ticket.resolutionPlaceholder')}</span>}
                </p>
              )}
            </section>

            {/* Audit trail */}
            <section>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                <History size={12} /> {t('ticket.auditTrail')}
              </div>
              <div className="space-y-2">
                {[...ticket.auditLogs].reverse().map((log) => (
                  <div key={log.id} className="flex gap-2 text-[11px]">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
                    <div>
                      <div className="text-slate-600">{log.actionSummary}</div>
                      <div className="text-slate-400">
                        {log.actorName} · {formatRelativeTime(new Date(log.timestamp))}
                      </div>
                    </div>
                  </div>
                ))}
                {ticket.auditLogs.length === 0 && <div className="text-[11px] italic text-slate-400">{t('ticket.noAuditEntries')}</div>}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
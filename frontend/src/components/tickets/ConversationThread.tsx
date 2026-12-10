import { useMemo, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { formatRelativeTime } from '../../i18n';
import { Lock, Pencil, Search, Send, StickyNote } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';
import { hasPermission } from '../../store/permissions';
import type { EnterpriseTicket } from '../../types/ticketing';

export default function ConversationThread({ ticket }: { ticket: EnterpriseTicket }) {
  const addComment = useTicketStore((s) => s.addComment);
  const editComment = useTicketStore((s) => s.editComment);
  const macros = useTicketStore((s) => s.macros);
  const renderMacro = useTicketStore((s) => s.renderMacro);
  const pushToast = useTicketStore((s) => s.pushToast);
  const permissions = useTicketStore((s) => s.currentUser.permissions);
  const currentUserId = useTicketStore((s) => s.currentUser.id);
  const { t } = useTranslation();

  // V5-15: internal notes are a service-desk coordination surface — the
  // backend rejects them (403) from callers without comment.readInternal and
  // rejects edits from non-authors without comment.editAny, so the tab and
  // the edit pencil are hidden rather than offered as guaranteed failures.
  const canInternal = hasPermission(permissions, 'comment.readInternal');
  const canEditAny = hasPermission(permissions, 'comment.editAny');

  const [mode, setMode] = useState<'public' | 'internal'>('public');
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const visibleComments = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...ticket.comments].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    if (!q) return sorted;
    return sorted.filter(
      (c) => c.body.toLowerCase().includes(q) || c.authorName.toLowerCase().includes(q),
    );
  }, [ticket.comments, search]);

  const submit = () => {
    if (!draft.trim()) return;
    let body = draft;
    // Macro shortcut expansion: replace /shortcut tokens with rendered templates
    for (const macro of macros) {
      if (body.includes(macro.shortcut)) {
        body = body.replaceAll(macro.shortcut, renderMacro(macro, ticket));
      }
    }
    addComment(ticket.id, body, mode === 'internal');
    setDraft('');
    pushToast(mode === 'public' ? t('conversation.replySent') : t('conversation.noteSaved'), 'success');
  };

  const insertMacro = (shortcut: string) => {
    const macro = macros.find((m) => m.shortcut === shortcut);
    if (!macro) return;
    setDraft((prev) => (prev ? `${prev}\n${renderMacro(macro, ticket)}` : renderMacro(macro, ticket)));
    textareaRef.current?.focus();
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Comment search */}
      <div className="relative">
        <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('conversation.searchPlaceholder')}
          className="input-base !pl-8 text-xs"
        />
      </div>

      {/* Thread */}
      <div className="space-y-3">
        {visibleComments.map((c) => (
          <div
            key={c.id}
            className={clsx(
              'rounded-lg border p-3',
              c.isInternalNote ? 'border-amber-300 bg-amber-50/70' : 'border-slate-200 bg-white',
            )}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-800">{c.authorName}</span>
                <span className="text-[10px] text-slate-400">{c.authorRole}</span>
                {c.isInternalNote && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                    <Lock size={9} /> {t('conversation.internal')}
                  </span>
                )}
                <span className="text-[10px] text-slate-400">
                  {formatRelativeTime(new Date(c.createdAt))}
                  {c.editedAt && t('conversation.edited')}
                </span>
              </div>
              {(c.authorId === currentUserId || canEditAny) && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCommentId(c.id);
                    setEditDraft(c.body);
                  }}
                  className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                  aria-label={t('conversation.editComment')}
                >
                  <Pencil size={12} />
                </button>
              )}
            </div>
            {editingCommentId === c.id ? (
              <div className="space-y-1.5">
                <textarea
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  rows={3}
                  className="input-base resize-y text-xs"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn-primary !px-2 !py-1 text-xs"
                    onClick={() => {
                      if (editDraft.trim()) editComment(ticket.id, c.id, editDraft.trim());
                      setEditingCommentId(null);
                      pushToast(t('conversation.commentUpdated'), 'success');
                    }}
                  >
                    {t('common.save')}
                  </button>
                  <button type="button" className="btn-secondary !px-2 !py-1 text-xs" onClick={() => setEditingCommentId(null)}>
                    {t('common.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">{c.body}</p>
            )}
          </div>
        ))}
        {visibleComments.length === 0 && (
          <div className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-400">
            {search ? t('conversation.noMatches') : t('conversation.empty')}
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-2 pt-2">
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setMode('public')}
              className={clsx(
                'flex items-center gap-1.5 rounded-t-md px-3 py-1.5 text-xs font-medium transition-colors',
                mode === 'public' ? 'bg-white text-indigo-700 shadow-[inset_0_-2px_0_0_theme(colors.indigo.600)]' : 'text-slate-500 hover:text-slate-700',
              )}
            >
              <Send size={12} /> {t('conversation.publicReply')}
            </button>
            {canInternal && (
              <button
                type="button"
                onClick={() => setMode('internal')}
                className={clsx(
                  'flex items-center gap-1.5 rounded-t-md px-3 py-1.5 text-xs font-medium transition-colors',
                  mode === 'internal' ? 'bg-amber-50 text-amber-700 shadow-[inset_0_-2px_0_0_theme(colors.amber.500)]' : 'text-slate-500 hover:text-slate-700',
                )}
              >
                <StickyNote size={12} /> {t('conversation.internalNoteTab')}
              </button>
            )}
          </div>
          <select
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) insertMacro(e.target.value);
              e.target.value = '';
            }}
            className="mb-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="" disabled>
              {t('conversation.insertMacro')}
            </option>
            {macros.map((m) => (
              <option key={m.id} value={m.shortcut}>
                {m.shortcut} — {m.title}
              </option>
            ))}
          </select>
        </div>
        <div className={clsx('p-2', mode === 'internal' && 'rounded-b-lg bg-amber-50/70')}>
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
            }}
            rows={4}
            placeholder={
              mode === 'public'
                ? t('conversation.publicPlaceholder', { name: ticket.requester.name })
                : t('conversation.internalPlaceholder')
            }
            className={clsx(
              'input-base resize-y text-xs',
              mode === 'internal' && 'border-amber-300 bg-amber-50/50 focus:border-amber-500 focus:ring-amber-500/20',
            )}
          />
          <div className="mt-2 flex items-center justify-between">
            {/* Hint text carries no emoji: the lock is a Lucide icon so it
                inherits the text colour and renders identically everywhere,
                unlike 🔒 which varies by platform font. */}
            <span className="flex items-center gap-1 text-[10px] text-slate-400">
              {mode === 'internal' && <Lock size={11} className="shrink-0" />}
              {mode === 'internal' ? t('conversation.internalHint') : t('conversation.publicHint')}
            </span>
            <button type="button" className={clsx(mode === 'internal' ? 'btn-primary !bg-amber-600 hover:!bg-amber-700' : 'btn-primary')} onClick={submit} disabled={!draft.trim()}>
              {mode === 'public' ? t('conversation.sendReply') : t('conversation.saveNote')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
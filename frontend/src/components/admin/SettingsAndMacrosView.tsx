import { useState } from 'react';
import { Pencil, Plus, Trash2, Workflow } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';
import { CATEGORIES, type ResponseMacro } from '../../types/ticketing';

const EMPTY_MACRO: Omit<ResponseMacro, 'id'> = {
  title: '',
  shortcut: '',
  bodyTemplate: 'Hi {{requester.name}},\n\nRegarding {{ticket.id}}…\n\n— {{agent.name}}',
};

export default function SettingsAndMacrosView() {
  const macros = useTicketStore((s) => s.macros);
  const upsertMacro = useTicketStore((s) => s.upsertMacro);
  const deleteMacro = useTicketStore((s) => s.deleteMacro);
  const renderMacro = useTicketStore((s) => s.renderMacro);
  const routingRules = useTicketStore((s) => s.routingRules);
  const updateRoutingRule = useTicketStore((s) => s.updateRoutingRule);
  const agents = useTicketStore((s) => s.agents);
  const tickets = useTicketStore((s) => s.tickets);
  const pushToast = useTicketStore((s) => s.pushToast);
  const { t } = useTranslation();

  const [draft, setDraft] = useState<Omit<ResponseMacro, 'id'> & { id?: string }>(EMPTY_MACRO);
  const [isEditing, setIsEditing] = useState(false);

  const sampleTicket = tickets[0];
  const preview = renderMacro({ ...draft, id: draft.id ?? 'preview' }, sampleTicket);

  const startNew = () => {
    setDraft(EMPTY_MACRO);
    setIsEditing(false);
  };

  const startEdit = (macro: ResponseMacro) => {
    setDraft({ ...macro });
    setIsEditing(true);
  };

  const save = () => {
    if (!draft.title.trim() || !draft.shortcut.trim()) {
      pushToast(t('macros.required'), 'error');
      return;
    }
    upsertMacro(draft);
    pushToast(isEditing ? t('macros.updated') : t('macros.created'), 'success');
    startNew();
  };

  return (
    <div className="grid gap-4 px-4 pb-6 lg:grid-cols-2">
      {/* Macro editor */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <Workflow size={15} className="text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">{t('macros.title')}</h2>
          </div>
          <button type="button" className="btn-secondary !py-1 text-xs" onClick={startNew}>
            <Plus size={12} /> {t('macros.newMacro')}
          </button>
        </div>

        <div className="space-y-3 p-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('macros.macroTitle')}</label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder={t('macros.titlePlaceholder')}
                className="input-base text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('macros.shortcut')}</label>
              <input
                type="text"
                value={draft.shortcut}
                onChange={(e) => setDraft({ ...draft, shortcut: e.target.value })}
                placeholder="/db-failover"
                className="input-base font-mono text-xs"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {t('macros.bodyTemplate')} <span className="font-normal text-slate-400">{t('macros.bodyTemplateHint')}</span>
            </label>
            <textarea
              value={draft.bodyTemplate}
              onChange={(e) => setDraft({ ...draft, bodyTemplate: e.target.value })}
              rows={6}
              className="input-base resize-y font-mono text-xs"
            />
          </div>
          <div>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t('macros.livePreview')}</div>
            <pre className="whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-600">
              {preview}
            </pre>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn-primary" onClick={save}>
              {isEditing ? t('macros.updateMacro') : t('macros.createMacro')}
            </button>
            {isEditing && (
              <button type="button" className="btn-secondary" onClick={startNew}>
                {t('macros.cancelEdit')}
              </button>
            )}
          </div>
        </div>

        <div className="border-t border-slate-200">
          {macros.map((macro) => (
            <div key={macro.id} className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5 last:border-0">
              <div className="min-w-0 flex-1">
                {/* Kept truncated, with `title` as the hover hint: unlike a
                    routing-rule category, the full value is always recoverable
                    here because the edit dialog opens pre-filled. The edit and
                    delete buttons carry the title in `aria-label` (assistive
                    tech only), so a visible tooltip was still needed. */}
                <div className="truncate text-xs font-medium text-slate-800" title={macro.title}>
                  {macro.title}
                </div>
                <div className="font-mono text-[11px] text-indigo-600">{macro.shortcut}</div>
              </div>
              <button
                type="button"
                onClick={() => startEdit(macro)}
                className="rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                aria-label={t('macros.editAria', { title: macro.title })}
              >
                <Pencil size={13} />
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteMacro(macro.id);
                  pushToast(t('macros.deleted', { title: macro.title }), 'info');
                }}
                className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                aria-label={t('macros.deleteAria', { title: macro.title })}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Routing rules */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">{t('macros.routingTitle')}</h2>
          <p className="text-[11px] text-slate-400">{t('macros.routingDesc')}</p>
        </div>
        <div className="divide-y divide-slate-100">
          {routingRules.map((rule) => (
            <div key={rule.id} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 px-4 py-3">
              <div className="min-w-0">
                {/*
                  Wraps rather than truncates (TODO_V4 #V4-2). The column is only
                  ~110px at the default width, and a category such as
                  "Infrastructure & Cloud" was clipped with no way to reveal the
                  rest — there was no `title` and the value is not editable here.
                  `break-words` keeps an unbroken token inside the box.
                */}
                <div className="break-words text-xs font-medium text-slate-800">
                  {rule.category}
                </div>
                <div className="text-[11px] text-slate-400">{t('macros.slaTarget', { minutes: rule.slaTargetMinutes })}</div>
              </div>
              <div className="space-y-1.5">
                <input
                  type="text"
                  value={rule.team}
                  onChange={(e) => updateRoutingRule(rule.id, { team: e.target.value })}
                  className="input-base !w-40 !py-1 text-xs"
                  placeholder={t('macros.teamPlaceholder')}
                />
                <select
                  value={rule.assigneeId ?? ''}
                  onChange={(e) => updateRoutingRule(rule.id, { assigneeId: e.target.value || null })}
                  className="input-base !w-40 !py-1 text-xs"
                >
                  <option value="">{t('common.unassigned')}</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="number"
                min={5}
                value={rule.slaTargetMinutes}
                onChange={(e) => updateRoutingRule(rule.id, { slaTargetMinutes: Number(e.target.value) })}
                className="input-base !w-20 !py-1 font-mono text-xs tabular-nums"
                title={t('macros.slaTargetTitle')}
              />
            </div>
          ))}
        </div>
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-400">
          {t('macros.categoriesCovered')} {routingRules.map((r) => r.category).length} / {CATEGORIES.length}
        </div>
      </section>
    </div>
  );
}
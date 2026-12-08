import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { Mail, RefreshCw, Save, ServerCog, FileText, Inbox } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';

type Tab = 'smtp' | 'templates' | 'outbox';

const TABS: { key: Tab; labelKey: string; icon: typeof Mail }[] = [
  { key: 'smtp', labelKey: 'email.smtpServer', icon: ServerCog },
  { key: 'templates', labelKey: 'email.templates', icon: FileText },
  { key: 'outbox', labelKey: 'email.outbox', icon: Inbox },
];

export default function EmailNotificationsView() {
  const smtpSettings = useTicketStore((s) => s.smtpSettings);
  const emailTemplates = useTicketStore((s) => s.emailTemplates);
  const emailOutbox = useTicketStore((s) => s.emailOutbox);
  const refreshEmailSettings = useTicketStore((s) => s.refreshEmailSettings);
  const saveSmtpSettings = useTicketStore((s) => s.saveSmtpSettings);
  const saveEmailTemplate = useTicketStore((s) => s.saveEmailTemplate);
  const refreshEmailOutbox = useTicketStore((s) => s.refreshEmailOutbox);

  const [tab, setTab] = useState<Tab>('smtp');
  const [loading, setLoading] = useState(true);
  const { t } = useTranslation();

  // SMTP form draft
  const [host, setHost] = useState('');
  const [port, setPort] = useState(587);
  const [secure, setSecure] = useState(false);
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [fromEmail, setFromEmail] = useState('');
  const [fromName, setFromName] = useState('');
  const [saving, setSaving] = useState(false);

  // Template drafts keyed by template id
  const [templateDrafts, setTemplateDrafts] = useState<Record<string, { subject: string; body: string }>>({});
  const [savedTemplateId, setSavedTemplateId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await refreshEmailSettings();
        await refreshEmailOutbox();
      } catch {
        // toasts already pushed by the store actions
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshEmailSettings, refreshEmailOutbox]);

  // Sync the SMTP form whenever settings load/change
  useEffect(() => {
    if (smtpSettings) {
      setHost(smtpSettings.host);
      setPort(smtpSettings.port);
      setSecure(smtpSettings.secure);
      setUser(smtpSettings.user);
      setFromEmail(smtpSettings.fromEmail);
      setFromName(smtpSettings.fromName);
      setPassword('');
    }
  }, [smtpSettings]);

  useEffect(() => {
    const drafts: Record<string, { subject: string; body: string }> = {};
    for (const tpl of emailTemplates) {
      drafts[tpl.id] = { subject: tpl.subject, body: tpl.body };
    }
    setTemplateDrafts(drafts);
  }, [emailTemplates]);

  const saveSmtp = async () => {
    setSaving(true);
    try {
      await saveSmtpSettings({
        host,
        port,
        secure,
        user,
        // Only send the password when the admin typed one; empty keeps current.
        ...(password ? { password } : {}),
        fromEmail,
        fromName,
      });
      setPassword('');
    } catch {
      // toast pushed by the store
    } finally {
      setSaving(false);
    }
  };

  const smtpReady = Boolean(smtpSettings?.host && smtpSettings?.fromEmail);

  return (
    <div className="space-y-4 px-4 pb-6">
      {/* Status banner + tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {TABS.map(({ key, labelKey, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={clsx(
                'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                tab === key ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200',
              )}
            >
              <Icon size={13} /> {t(labelKey)}
            </button>
          ))}
        </div>
        <div
          className={clsx(
            'flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium',
            smtpReady ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700',
          )}
        >
          <Mail size={12} />
          {loading ? t('email.checking') : smtpReady ? t('email.smtpReady') : t('email.smtpMissing')}
        </div>
      </div>

      {loading ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
          {t('email.loading')}
        </div>
      ) : tab === 'smtp' ? (
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">{t('email.smtpSettings')}</h2>
            <p className="text-[11px] text-slate-400">
              {t('email.smtpSettingsDesc')}
            </p>
          </div>
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('email.smtpHost')}</label>
              <input type="text" value={host} onChange={(e) => setHost(e.target.value)} placeholder="smtp.acmecorp.com" className="input-base text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">{t('email.port')}</label>
                <input type="number" min={1} max={65535} value={port} onChange={(e) => setPort(Number(e.target.value))} className="input-base font-mono text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">{t('email.tlsImplicit')}</label>
                <select value={secure ? '1' : '0'} onChange={(e) => setSecure(e.target.value === '1')} className="input-base text-xs">
                  <option value="0">{t('email.starttlsNone')}</option>
                  <option value="1">{t('email.implicitTls')}</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('email.username')}</label>
              <input type="text" value={user} onChange={(e) => setUser(e.target.value)} autoComplete="off" className="input-base text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t('common.password')} {smtpSettings?.hasPassword && <span className="font-normal text-emerald-600">{t('email.passwordSaved')}</span>}
              </label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" className="input-base text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('email.fromEmail')}</label>
              <input type="email" value={fromEmail} onChange={(e) => setFromEmail(e.target.value)} placeholder="itsm@acmecorp.com" className="input-base text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('email.fromName')}</label>
              <input type="text" value={fromName} onChange={(e) => setFromName(e.target.value)} className="input-base text-xs" />
            </div>
          </div>
          <div className="flex gap-2 border-t border-slate-200 px-4 py-3">
            <button type="button" className="btn-primary" onClick={saveSmtp} disabled={saving}>
              <Save size={13} /> {saving ? t('users.saving') : t('email.saveSettings')}
            </button>
          </div>
        </section>
      ) : tab === 'templates' ? (
        <div className="space-y-4">
          {emailTemplates.map((tpl) => {
            const draft = templateDrafts[tpl.id] ?? { subject: tpl.subject, body: tpl.body };
            const dirty = draft.subject !== tpl.subject || draft.body !== tpl.body;
            return (
              <section key={tpl.id} className="rounded-lg border border-slate-200 bg-white">
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">{tpl.name}</h2>
                    <div className="font-mono text-[11px] text-indigo-600">{tpl.eventKey}</div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={tpl.enabled}
                      onChange={(e) => void saveEmailTemplate(tpl.id, { enabled: e.target.checked })}
                    />
                    {t('email.enabled')}
                  </label>
                </div>
                <div className="space-y-3 p-4">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">{t('email.subject')}</label>
                    <input type="text" value={draft.subject} onChange={(e) => setTemplateDrafts((d) => ({ ...d, [tpl.id]: { ...draft, subject: e.target.value } }))} className="input-base text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      {t('email.body')} <span className="font-normal text-slate-400">{t('email.bodyHint')}</span>
                    </label>
                    <textarea rows={8} value={draft.body} onChange={(e) => setTemplateDrafts((d) => ({ ...d, [tpl.id]: { ...draft, body: e.target.value } }))} className="input-base resize-y font-mono text-xs" />
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={!dirty || savedTemplateId === tpl.id}
                    onClick={async () => {
                      try {
                        await saveEmailTemplate(tpl.id, { subject: draft.subject, body: draft.body });
                        setSavedTemplateId(tpl.id);
                        setTimeout(() => setSavedTemplateId((cur) => (cur === tpl.id ? null : cur)), 2000);
                      } catch {
                        // toast pushed by the store
                      }
                    }}
                  >
                    <Save size={13} /> {savedTemplateId === tpl.id ? t('email.saved') : t('email.saveTemplate')}
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{t('email.outboxTitle')}</h2>
              <p className="text-[11px] text-slate-400">{t('email.outboxDesc')}</p>
            </div>
            <button type="button" className="btn-secondary !py-1 text-xs" onClick={() => void refreshEmailOutbox()}>
              <RefreshCw size={12} /> {t('email.refresh')}
            </button>
          </div>
          {emailOutbox.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              {t('email.outboxEmpty')}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {emailOutbox.map((msg) => (
                <div key={msg.id} className="grid grid-cols-[auto_1fr_auto] items-start gap-3 px-4 py-3">
                  <span
                    className={clsx(
                      'mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                      msg.status === 'SENT' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700',
                    )}
                  >
                    {msg.status}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-slate-800">{msg.subject}</div>
                    <div className="text-[11px] text-slate-400">
                      → {msg.to} · {msg.eventKey} · {new Date(msg.createdAt).toLocaleString()}
                      {msg.error && <span className="text-red-500"> · {msg.error}</span>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
import { useState } from 'react';
import { LogIn, LogOut, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';
import { DEFAULT_LOGIN_USERNAME } from '../../config/env';

export default function SignInControl() {
  const { t } = useTranslation();
  const connected = useTicketStore((s) => s.apiConnected());
  const currentUser = useTicketStore((s) => s.currentUser);
  const login = useTicketStore((s) => s.login);
  const logout = useTicketStore((s) => s.logout);

  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!username.trim() || !password) return;
    setBusy(true);
    try {
      await login(username.trim(), password);
      setOpen(false);
      setUsername('');
      setPassword('');
    } catch {
      // store already pushed an error toast
    } finally {
      setBusy(false);
    }
  };

  if (!connected) {
    return (
      <>
        <button type="button" className="btn-secondary shrink-0 !px-2 sm:!px-3" onClick={() => setOpen(true)}>
          <LogIn size={16} /> <span className="hidden md:inline">{t('login.signIn')}</span>
        </button>
        {open && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
            role="dialog"
            aria-modal="true"
            aria-label={t('login.dialogAria')}
          >
            <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">{t('login.dialogTitle')}</h2>
                <button type="button" aria-label={t('common.close')} onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600">
                  <X size={16} />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
                className="space-y-3"
              >
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500" htmlFor="signin-username">
                    {t('login.usernameLabel')}
                  </label>
                  <input
                    id="signin-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={DEFAULT_LOGIN_USERNAME}
                    className="input-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500" htmlFor="signin-password">
                    {t('common.password')}
                  </label>
                  <input
                    id="signin-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-base"
                  />
                </div>
                <button type="submit" className="btn-primary w-full justify-center" disabled={busy}>
                  {busy ? t('login.signingIn') : t('login.signIn')}
                </button>
                <p className="text-[11px] text-slate-400">
                  {t('login.dialogHint')}
                </p>
              </form>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <button
      type="button"
      className="btn-secondary shrink-0 !px-2 sm:!px-3"
      title={t('login.signedInAs', { email: currentUser.email })}
      onClick={logout}
    >
      <LogOut size={16} /> <span className="hidden md:inline">{t('shell.signOut')}</span>
    </button>
  );
}
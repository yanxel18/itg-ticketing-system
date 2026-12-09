import { useState } from 'react';
import { Lock, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';
import LogoMark from './Logo';
import { APP_TITLE } from '../../config/env';

/**
 * Full-screen login gate (v2 #12): the only surface visible when signed out.
 * No ticket/user/demo data is rendered until a valid API session exists.
 */
export default function LoginScreen() {
  const { t } = useTranslation();
  const login = useTicketStore((s) => s.login);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(username.trim(), password);
    } catch {
      // store already pushed an error toast
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <LogoMark size={48} />
          <h1 className="text-lg font-semibold text-slate-900">{APP_TITLE}</h1>
          <p className="text-xs text-slate-500">
            {t('login.welcome')} {t('login.restrictedHint')}
          </p>
        </div>

        <form onSubmit={(e) => void submit(e)} className="space-y-3 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="login-username">
              {t('login.usernameLabel')}
            </label>
            <div className="relative">
              <UserRound size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="input-base w-full !pl-8 text-xs"
                placeholder={t('login.usernamePlaceholder')}
                required
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="login-password">
              {t('common.password')}
            </label>
            <div className="relative">
              <Lock size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-base w-full !pl-8 text-xs"
                placeholder={t('login.passwordPlaceholder')}
                required
              />
            </div>
          </div>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? t('login.signingIn') : t('login.signIn')}
          </button>
          <p className="text-center text-[11px] text-slate-400">
            {t('login.accountsManaged')}
          </p>
        </form>
      </div>
    </div>
  );
}
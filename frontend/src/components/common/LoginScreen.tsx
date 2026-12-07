import { useState } from 'react';
import { LifeBuoy, Lock, Mail } from 'lucide-react';
import { useTicketStore } from '../../store/useTicketStore';

/**
 * Full-screen login gate (v2 #12): the only surface visible when signed out.
 * No ticket/user/demo data is rendered until a valid API session exists.
 */
export default function LoginScreen() {
  const login = useTicketStore((s) => s.login);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email.trim(), password);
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
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <LifeBuoy size={24} />
          </div>
          <h1 className="text-lg font-semibold text-slate-900">AcmeCorp ITSM</h1>
          <p className="text-xs text-slate-500">
            Sign in to access the ticketing workspace. All data is restricted to
            authenticated sessions.
          </p>
        </div>

        <form onSubmit={(e) => void submit(e)} className="space-y-3 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="login-email">
              Email
            </label>
            <div className="relative">
              <Mail size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-base w-full !pl-8 text-xs"
                placeholder="you@acmecorp.com"
                required
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="login-password">
              Password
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
                placeholder="••••••••"
                required
              />
            </div>
          </div>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign In'}
          </button>
          <p className="text-center text-[11px] text-slate-400">
            Accounts are managed by administrators (Sidebar → User Management).
          </p>
        </form>
      </div>
    </div>
  );
}
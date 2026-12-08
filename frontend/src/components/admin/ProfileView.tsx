import { useState } from 'react';
import { KeyRound, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';

/**
 * My Profile view (v2 #11): shows the signed-in user's account details and
 * lets them change their password. Available to every signed-in user.
 */
export default function ProfileView() {
  const currentUser = useTicketStore((s) => s.currentUser);
  const connected = useTicketStore((s) => s.apiConnected());
  const changeMyPassword = useTicketStore((s) => s.changeMyPassword);
  const { t } = useTranslation();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) return; // input has minlength; belt & braces
    if (newPassword !== confirmPassword) {
      useTicketStore.getState().pushToast(t('profile.passwordsMismatch'), 'error');
      return;
    }
    setBusy(true);
    try {
      await changeMyPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch {
      // store already pushed an error toast
    } finally {
      setBusy(false);
    }
  };

  const rows: { label: string; value: string }[] = [
    { label: t('profile.fullName'), value: currentUser.name },
    { label: t('common.email'), value: currentUser.email },
    { label: t('users.colUsername'), value: currentUser.username || '—' },
    { label: t('users.base'), value: currentUser.base || '—' },
    { label: t('common.role'), value: currentUser.role },
    { label: t('ticket.department'), value: currentUser.department },
  ];

  return (
    <div className="grid gap-4 px-4 pb-6 lg:grid-cols-2">
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
          <UserRound size={15} className="text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-900">{t('profile.accountDetails')}</h2>
        </div>
        <div className="p-4">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
              {currentUser.avatarInitials}
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">{currentUser.name}</div>
              <div className="text-xs capitalize text-slate-500">{currentUser.role}</div>
            </div>
          </div>
          <dl className="divide-y divide-slate-100">
            {rows.map((r) => (
              <div key={r.label} className="flex items-center justify-between py-2 text-xs">
                <dt className="font-medium text-slate-500">{r.label}</dt>
                <dd className="font-mono text-slate-800">{r.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
          <KeyRound size={15} className="text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-900">{t('profile.changePassword')}</h2>
        </div>
        {!connected ? (
          <div className="p-4 text-xs text-amber-700">
            {t('profile.offlineHint')}
          </div>
        ) : (
          <form onSubmit={(e) => void submit(e)} className="space-y-3 p-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="pf-current">
                {t('profile.currentPassword')}
              </label>
              <input
                id="pf-current"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="input-base text-xs"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="pf-new">
                {t('profile.newPassword')} <span className="font-normal text-slate-400">{t('profile.minHint')}</span>
              </label>
              <input
                id="pf-new"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="input-base text-xs"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="pf-confirm">
                {t('profile.confirmNewPassword')}
              </label>
              <input
                id="pf-confirm"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="input-base text-xs"
                required
              />
            </div>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? t('profile.changing') : t('profile.changePasswordBtn')}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
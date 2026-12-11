import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { KeyRound, Pencil, Plus, Power, Trash2, Users as UsersIcon, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';
import {
  USER_BASES,
  type ManagedUser,
  type UserBase,
  type UserUpsertInput,
} from '../../types/ticketing';

const ROLES: { value: NonNullable<UserUpsertInput['role']>; labelKey: string }[] = [
  { value: 'admin', labelKey: 'users.roleAdmin' },
  { value: 'agent', labelKey: 'users.roleAgent' },
  { value: 'requester', labelKey: 'users.roleRequester' },
];

interface UserDraft extends UserUpsertInput {
  password: string;
}

const EMPTY_DRAFT: UserDraft = {
  email: '',
  username: '',
  name: '',
  title: '',
  base: 'JTY',
  role: 'agent',
  active: true,
  password: '',
};

function toDraft(u: ManagedUser): UserDraft {
  return {
    email: u.email,
    username: u.username ?? '',
    name: u.name,
    title: u.title ?? '',
    base: u.base,
    role: u.role,
    active: u.active,
    password: '',
  };
}

/**
 * User management admin page (v2 #10). Requires an API connection: user
 * accounts live in the database, so the view disables editing when offline.
 */
export default function UserManagementView() {
  const users = useTicketStore((s) => s.users);
  const connected = useTicketStore((s) => s.apiConnected());
  const currentUser = useTicketStore((s) => s.currentUser);
  const createUser = useTicketStore((s) => s.createUser);
  const updateUser = useTicketStore((s) => s.updateUser);
  const deleteUser = useTicketStore((s) => s.deleteUser);
  const pushToast = useTicketStore((s) => s.pushToast);
  // Set when a global search result pointed at a user account (V5-17):
  // highlight that row and scroll it into view. Any view change clears it.
  const highlightUserId = useTicketStore((s) => s.highlightUserId);
  // V6-4: users with a live connection right now (bootstrap snapshot +
  // presence stream transitions).
  const onlineUserIds = useTicketStore((s) => s.onlineUserIds);
  const { t } = useTranslation();

  useEffect(() => {
    if (!highlightUserId) return;
    const row = document.querySelector(
      `[data-user-id="${CSS.escape(highlightUserId)}"]`,
    );
    row?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [highlightUserId]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<UserDraft>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);

  const isAdmin = currentUser.role === 'admin';

  const startNew = () => {
    setDraft(EMPTY_DRAFT);
    setEditingId(null);
    setModalOpen(true);
  };

  const startEdit = (u: ManagedUser) => {
    setDraft(toDraft(u));
    setEditingId(u.id);
    setModalOpen(true);
  };

  const save = async () => {
    if (!draft.email?.trim() || !draft.name?.trim()) {
      pushToast(t('users.emailNameRequired'), 'error');
      return;
    }
    // Sign-in is by username, so an account without one can never be used —
    // whether it is created blank or edited blank. Caught here rather than by
    // a server round-trip; the API rejects both the same way.
    if (!draft.username?.trim()) {
      pushToast(t('users.usernameRequired'), 'error');
      return;
    }
    if (!editingId && draft.password.length < 8) {
      pushToast(t('users.passwordTooShort'), 'error');
      return;
    }
    if (editingId && draft.password && draft.password.length < 8) {
      pushToast(t('users.passwordTooShort'), 'error');
      return;
    }
    setBusy(true);
    try {
      const { password, ...rest } = draft;
      const clean: UserUpsertInput = {
        ...rest,
        username: rest.username?.trim() || null,
        title: rest.title?.trim() || null,
      };
      if (editingId) {
        await updateUser(editingId, password ? { ...clean, password } : clean);
        pushToast(t('users.userUpdated'), 'success');
      } else {
        await createUser({ ...clean, password });
        pushToast(t('users.userCreated'), 'success');
      }
      setModalOpen(false);
    } catch {
      // store already pushed an error toast
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (u: ManagedUser) => {
    setBusy(true);
    try {
      await updateUser(u.id, { active: !u.active });
      pushToast(u.active ? t('users.userDeactivated') : t('users.userReactivated'), 'success');
    } catch {
      // toast already shown
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (u: ManagedUser) => {
    const password = window.prompt(t('users.passwordResetPrompt', { name: u.name }));
    if (password === null) return;
    if (password.length < 8) {
      pushToast(t('users.passwordTooShort'), 'error');
      return;
    }
    setBusy(true);
    try {
      await updateUser(u.id, { password });
      pushToast(t('users.passwordResetDone'), 'success');
    } catch {
      // toast already shown
    } finally {
      setBusy(false);
    }
  };

  const remove = async (u: ManagedUser) => {
    if (!window.confirm(t('users.deleteConfirm', { name: u.name, email: u.email }))) return;
    setBusy(true);
    try {
      await deleteUser(u.id);
      pushToast(t('users.userDeleted'), 'success');
    } catch {
      // toast already shown
    } finally {
      setBusy(false);
    }
  };

  if (!connected || !isAdmin) {
    return (
      <div className="mx-4 rounded-lg border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
        <div className="mb-1 font-semibold">{t('users.unavailableTitle')}</div>
        {connected
          ? t('users.noPermission')
          : t('users.offlineHint')}
      </div>
    );
  }

  return (
    <div className="px-4 pb-6">
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <UsersIcon size={15} className="text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">{t('users.accounts')}</h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {users.length}
            </span>
            <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              {t('users.onlineNow', { count: onlineUserIds.length })}
            </span>
          </div>
          <button type="button" className="btn-secondary !py-1 text-xs" onClick={startNew} disabled={busy}>
            <Plus size={12} /> {t('users.newUser')}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-400">
                <th className="px-4 py-2 font-semibold">{t('users.colUser')}</th>
                <th className="px-4 py-2 font-semibold">{t('users.colUsername')}</th>
                <th className="px-4 py-2 font-semibold">{t('common.email')}</th>
                <th className="px-4 py-2 font-semibold">{t('users.base')}</th>
                <th className="px-4 py-2 font-semibold">{t('common.role')}</th>
                <th className="px-4 py-2 font-semibold">{t('common.status')}</th>
                <th className="px-4 py-2 text-right font-semibold">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr
                  key={u.id}
                  data-user-id={u.id}
                  className={clsx(
                    'border-b border-slate-50 last:border-0 hover:bg-slate-50/60',
                    // V5-17: the row a search result pointed at.
                    highlightUserId === u.id && 'bg-indigo-50 hover:bg-indigo-50',
                  )}
                >
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-slate-800">{u.name}</span>
                      {onlineUserIds.includes(u.id) && (
                        <span
                          className="inline-block h-2 w-2 rounded-full bg-emerald-500"
                          role="img"
                          aria-label={t('users.online')}
                          title={t('users.online')}
                        />
                      )}
                    </div>
                    {u.title && <div className="text-[11px] text-slate-400">{u.title}</div>}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">{u.username ?? '—'}</td>
                  <td className="px-4 py-2.5 text-slate-600">{u.email}</td>
                  <td className="px-4 py-2.5">
                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700">
                      {u.base}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 capitalize text-slate-600">{u.role}</td>
                  <td className="px-4 py-2.5">
                    {u.active ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">{t('users.active')}</span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">{t('users.inactive')}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1">
                      <button type="button" className="btn-secondary !px-1.5 !py-1" title={t('users.editUserAria')} onClick={() => startEdit(u)} disabled={busy}>
                        <Pencil size={12} />
                      </button>
                      <button type="button" className="btn-secondary !px-1.5 !py-1" title={t('users.resetPasswordTitle')} onClick={() => void resetPassword(u)} disabled={busy}>
                        <KeyRound size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn-secondary !px-1.5 !py-1"
                        title={u.active ? t('users.deactivateTitle') : t('users.reactivateTitle')}
                        onClick={() => void toggleActive(u)}
                        disabled={busy}
                      >
                        <Power size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn-secondary !px-1.5 !py-1 !text-rose-600"
                        title={t('users.deleteUserTitle')}
                        onClick={() => void remove(u)}
                        disabled={busy}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    {t('users.noUsers')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? t('users.editUser') : t('users.newUser')}
        >
          <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">{editingId ? t('users.editUser') : t('users.newUser')}</h2>
              <button type="button" aria-label={t('common.close')} onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={16} />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="um-name">{t('common.name')} *</label>
                  <input
                    id="um-name"
                    type="text"
                    value={draft.name ?? ''}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="input-base text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="um-username">
                    {t('users.colUsername')} <span className="text-red-500"> *</span>{' '}
                    <span className="font-normal text-slate-400">{t('users.usernameHint')}</span>
                  </label>
                  <input
                    id="um-username"
                    type="text"
                    value={draft.username ?? ''}
                    onChange={(e) => setDraft({ ...draft, username: e.target.value })}
                    placeholder="jt0191340"
                    className="input-base font-mono text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="um-email">{t('common.email')} *</label>
                  <input
                    id="um-email"
                    type="email"
                    value={draft.email ?? ''}
                    onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    className="input-base text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="um-title">{t('users.title')}</label>
                  <input
                    id="um-title"
                    type="text"
                    value={draft.title ?? ''}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    className="input-base text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="um-base">{t('users.base')}</label>
                  <select
                    id="um-base"
                    value={draft.base ?? 'JTY'}
                    onChange={(e) => setDraft({ ...draft, base: e.target.value as UserBase })}
                    className="input-base text-xs"
                  >
                    {USER_BASES.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="um-role">{t('common.role')}</label>
                  <select
                    id="um-role"
                    value={draft.role ?? 'agent'}
                    onChange={(e) => setDraft({ ...draft, role: e.target.value as UserDraft['role'] })}
                    className="input-base text-xs"
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>{t(r.labelKey)}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="um-password">
                  {editingId ? t('users.passwordNew') : t('users.passwordRequired')}{' '}
                  <span className="font-normal text-slate-400">
                    {editingId ? t('users.passwordKeepHint') : t('users.passwordMinHint')}
                  </span>
                </label>
                <input
                  id="um-password"
                  type="password"
                  autoComplete="new-password"
                  value={draft.password}
                  onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                  className="input-base text-xs"
                  required={!editingId}
                />
              </div>
              {editingId && (
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={draft.active ?? true}
                    onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                  />
                  {t('users.accountActive')}
                </label>
              )}
              <div className="flex gap-2 pt-1">
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy ? t('users.saving') : editingId ? t('users.updateUser') : t('users.createUser')}
                </button>
                <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)} disabled={busy}>
                  {t('common.cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
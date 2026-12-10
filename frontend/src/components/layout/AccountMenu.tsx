import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import { ChevronUp, LogOut, UserRound } from 'lucide-react';
import { useTicketStore } from '../../store/useTicketStore';
import type { UserRole } from '../../types/ticketing';

// Same label keys User Management uses, so a role reads identically in both
// places (users.role* exists in both locale bundles).
const ROLE_LABEL_KEYS: Record<UserRole, string> = {
  admin: 'users.roleAdmin',
  agent: 'users.roleAgent',
  requester: 'users.roleRequester',
};

// No hover background here: each item supplies its own, because two
// `hover:bg-*` classes on one element resolve by stylesheet order rather than
// by intent (see TODO_V5 #V5-19 for the related dark-mode problem).
const ITEM_CLASS =
  'flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500/40';

/**
 * The signed-in user's account menu (TODO_V5 #V5-14): the sidebar footer card
 * used to be a static label, and signing out lived in a separate header
 * button. Both now hang off the avatar, so the only identity controls in the
 * chrome are the ones a user expects to find on their own picture.
 */
export default function AccountMenu({ collapsed }: { collapsed: boolean }) {
  const { t } = useTranslation();
  const currentUser = useTicketStore((s) => s.currentUser);
  const setActiveView = useTicketStore((s) => s.setActiveView);
  const setMobileSidebarOpen = useTicketStore((s) => s.setMobileSidebarOpen);
  const logout = useTicketStore((s) => s.logout);

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const roleLabel = t(ROLE_LABEL_KEYS[currentUser.role]);

  // Focus the first item when the menu opens, so the keyboard never lands on
  // a control that is no longer where it was.
  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
  }, [open]);

  // Outside click and Escape. `mousedown` rather than `click` so the menu is
  // gone before the click can land on whatever was underneath it.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const onRootKeyDown = (e: React.KeyboardEvent) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
    );
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      // Let focus travel on; the menu should not trap it.
      setOpen(false);
    }
  };

  const choose = (view: 'profile') => {
    setOpen(false);
    setMobileSidebarOpen(false);
    setActiveView(view);
  };

  return (
    <div
      ref={rootRef}
      data-account-menu
      onKeyDown={onRootKeyDown}
      className={clsx('relative border-t border-slate-200', collapsed ? 'px-2 py-2' : 'px-3 py-3')}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        // Collapsed: the avatar is the only thing on the button, so it needs an
        // accessible name. Expanded: the name is visible text and an
        // aria-label would replace it for screen readers.
        aria-label={collapsed ? t('shell.accountMenu') : undefined}
        title={collapsed ? currentUser.name : undefined}
        className={clsx(
          'flex w-full items-center gap-2 rounded-md py-1 text-left transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30',
          collapsed ? 'justify-center px-0' : 'px-1.5',
        )}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
          {currentUser.avatarInitials}
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium text-slate-800">{currentUser.name}</span>
              <span className="block truncate text-[11px] text-slate-500">{roleLabel}</span>
            </span>
            <ChevronUp
              size={14}
              aria-hidden="true"
              className={clsx('shrink-0 text-slate-400 transition-transform', open && 'rotate-180')}
            />
          </>
        )}
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={t('shell.accountMenuLabel')}
          className={clsx(
            'absolute bottom-full z-50 mb-2 w-56 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg',
            collapsed ? 'left-0' : 'left-2',
          )}
        >
          <div className="border-b border-slate-100 px-3 pb-2 pt-1">
            <div className="truncate text-xs font-semibold text-slate-800">{currentUser.name}</div>
            <div className="truncate text-[11px] text-slate-500">{currentUser.username ?? currentUser.email}</div>
          </div>
          <button type="button" role="menuitem" className={clsx(ITEM_CLASS, 'text-slate-700 hover:bg-slate-100')} onClick={() => choose('profile')}>
            <UserRound size={14} aria-hidden="true" /> {t('shell.profile')}
          </button>
          <button
            type="button"
            role="menuitem"
            className={clsx(ITEM_CLASS, 'text-red-600 hover:bg-red-50')}
            onClick={() => {
              setOpen(false);
              setMobileSidebarOpen(false);
              logout();
            }}
          >
            <LogOut size={14} aria-hidden="true" /> {t('shell.signOut')}
          </button>
        </div>
      )}
    </div>
  );
}
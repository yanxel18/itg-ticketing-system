import { create } from 'zustand';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'itsm-theme';

function readStoredPreference(): ThemePreference {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    // Storage unavailable (private mode, etc.) — fall through to default.
  }
  return 'system';
}

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

/** Apply the resolved theme to <html> so Tailwind's `dark:` variants flip. */
function applyTheme(resolved: ResolvedTheme) {
  const root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = resolved;
}

interface ThemeStore {
  /** What the user picked (persisted; 'system' follows the OS). */
  preference: ThemePreference;
  /** What is currently rendered. */
  resolved: ResolvedTheme;
  setPreference: (preference: ThemePreference) => void;
  /** Cycle light → dark → system → light. */
  cycleTheme: () => void;
}

/** Convenience hook for components: returns the resolved theme + a simple toggle. */
export function useThemeToggle() {
  const { resolved, setPreference, preference } = useThemeStore();
  return {
    resolved,
    preference,
    toggle: () => setPreference(resolved === 'dark' ? 'light' : 'dark'),
  };
}

export const useThemeStore = create<ThemeStore>((set, get) => {
  const preference = readStoredPreference();
  const resolved: ResolvedTheme = preference === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : preference;
  applyTheme(resolved);

  return {
    preference,
    resolved,
    setPreference: (preference) => {
      try {
        window.localStorage.setItem(STORAGE_KEY, preference);
      } catch {
        // Non-fatal: theme simply won't persist.
      }
      applyTheme(preference === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : preference);
      set({ preference, resolved: document.documentElement.classList.contains('dark') ? 'dark' : 'light' });
    },
    cycleTheme: () => {
      const next: ThemePreference =
        get().preference === 'light' ? 'dark' : get().preference === 'dark' ? 'system' : 'light';
      get().setPreference(next);
    },
  };
});

// Follow OS changes while in 'system' mode.
if (typeof window !== 'undefined' && window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    const { preference, setPreference } = useThemeStore.getState();
    if (preference === 'system') setPreference('system');
  });
}